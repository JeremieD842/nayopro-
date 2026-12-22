import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  ArrowDown,
  ArrowRightLeft,
  ArrowUp,
  BadgeCheck,
  Ban,
  BarChart3,
  Bell,
  Bot,
  Briefcase,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  CreditCard,
  Crown,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Flag,
  FolderKanban,
  Globe,
  Handshake,
  Heart,
  Home,
  Image as ImageIcon,
  KeyRound,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  MessageCircle,
  Mic,
  Moon,
  Package,
  PauseCircle,
  Phone,
  Pin,
  Play,
  Plus,
  Power,
  Printer,
  Radio,
  RefreshCw,
  Search,
  Send,
  Settings,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Store,
  Trash2,
  Truck,
  Unlock,
  Upload,
  UserPlus,
  Users,
  Video,
  Volume2,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES, INITIAL_SITE_SETTINGS, isExpertVerifiedStrict } from '../data/kinshasaData.ts';
import { WORLD_COUNTRIES } from '../data/worldCountries.ts';
import {
  api,
  buildWhatsAppLink,
  getAuthToken,
  uploadMediaToCloudinary,
  type AdminMemberDossierResponse,
  type AdminOverviewResponse,
} from '../lib/api.ts';
import { DEFAULT_MAX_PRICE_FILTER, MultiPrice, formatSingleCurrency, formatSpaced, useCurrency } from '../lib/currency.tsx';
import { SITE_LANGUAGES, formatTranslation, tx, useLanguage } from '../lib/i18n.tsx';
import { buildOfficialInvoiceHtml, buildOfficialQuoteHtml, downloadHtmlDocument } from '../lib/invoiceHtml.ts';
import { PaymentLogo } from './PaymentLogo.tsx';
import {
  ADMIN_FOUNDER_EMAIL,
  type AdminAuthStatusReport,
  ensureAdminFirebaseSession,
  ensureFreshFirebaseAdminToken,
  firebaseAuth,
  inspectAdminAuthStatus,
  isFirebaseAdminSignedIn,
  resetAdminCacheAndReconnect,
  subscribeFirebaseAdminAuth,
  testConnection,
  waitForFirebaseAuthReady,
} from '../lib/firebase.ts';
import {
  COLLECTIONS,
  computeVisitorAggregates,
  createAbonnementOnline,
  deleteBannerOnline,
  deleteBillboardAdOnline,
  deleteFirestoreDocAdmin,
  deleteMaterialOnline,
  deletePartnerOnline,
  deleteProviderOnline,
  APP_SITE_VERSION,
  DEFAULT_VEILLE_SECONDS,
  extendBillboardAdDurationOnline,
  fetchAbonnementsOnline,
  fetchAdminCandidatsOnline,
  fetchAdminDemandesOnline,
  fetchAdminSosAlertsOnline,
  fetchAppSettingsDocOnline,
  fetchBannersOnline,
  fetchBillboardAdByIdOnline,
  fetchCountryRestrictionsOnline,
  fetchBroadcastsOnline,
  fetchOnlineBillboardAds,
  fetchOnlinePartners,
  fetchOnlineProviders,
  fetchOnlineUtilisateursForAdmin,
  fetchPaiementsRecusOnline,
  fetchGlobalMessageOnline,
  fetchPaymentNumbersOnline,
  fetchPricingRatesOnline,
  fetchPubZonePricingOnline,
  fetchReclamationsOnline,
  fetchRuntimeConfigOnline,
  fetchVisitorStats,
  fileToCompressedBannerUrl,
  formatHeureCongo,
  getLocallyDeletedAdIds,
  isHttpsStorageUrl,
  lookupReferenceOnline,
  markAdIdLocallyDeleted,
  markBlockedAttemptReviewedOnline,
  publishBannerOnline,
  publishBillboardAdOnline,
  publishMaterialOnline,
  publishPartnerOnline,
  publishProviderAndSubscriberOnline,
  saveAppSettingsDocOnline,
  saveCountryRestrictionsOnline,
  saveBroadcastMessageOnline,
  saveDepartmentsOnline,
  saveExchangeRatesOnline,
  savePaiementRecuOnline,
  savePaymentNumbersOnline,
  savePricingRatesOnline,
  saveGlobalMessageOnline,
  savePubZonePricingOnline,
  saveReclamationOnline,
  saveRuntimeConfigOnline,
  saveSiteSettingsOnline,
  subscribeAbonnementsOnline,
  subscribeBlockedAttemptsOnline,
  subscribeCountryRestrictionsOnline,
  type CountryRestrictionStatus,
  subscribeOnlineBillboardAds,
  subscribePaiementsRecusOnline,
  subscribeReclamationsOnline,
  syncFullCatalogToFirestore,
  syncServerDeletedAdIds,
  syncTestAccountInFirestoreOnline,
  updateAbonnementDecisionOnline,
  updateAlerteSosStatusOnline,
  updateBillboardAdOnline,
  updateBillboardAdStatusOnline,
  updateDemandeStatusOnline,
  uploadBillboardMediaToStorage,
  verifyAdminUploadAuth,
  verifyClientModeFromServer,
  verifyFirebaseCollectionsReadyOnline,
  DEFAULT_PUB_ZONE_PRICING,
  type BroadcastMessageRecord,
  type ClientVerificationSnapshot,
  type VisitorStats,
} from '../lib/firestoreSync.ts';
import { useFirestoreSync } from '../hooks/useFirestoreSync.ts';
import {
  BILLBOARD_COUNTRY_OPTIONS,
  BILLBOARD_PROVINCE_OPTIONS,
  BILLBOARD_TOP_CITY_OPTIONS,
  formatViewsCountFr,
} from '../lib/geoZone.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { POSTER_DIMENSIONS, POSTER_TEMPLATES, renderMarketingPosterCanvas } from '../lib/posterGenerator.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import {
  AUDIO_ONLY_INPUT_ACCEPT,
  BILLBOARD_FILE_INPUT_ACCEPT,
  clearActiveVideoIfMatches,
  compressPhotoForBillboard,
  computeAdExpirationIso,
  DEFAULT_NAYO_AD_IMAGE,
  detectMediaKindAndMime,
  EXPECTED_STORAGE_BUCKET,
  formatExpirationDateFr,
  generatePresetSoundFile,
  isBillboardAdExpired,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  MAX_BILLBOARD_PHOTOS,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SECONDS,
  MEDIA_ADDED_SUCCESS_MESSAGE,
  MEDIA_UPLOAD_LIMIT_BANNER,
  normalizeClientLink,
  notifyAudioWillPlay,
  notifyVideoWillPlay,
  PHOTO_ONLY_INPUT_ACCEPT,
  probeAudioDuration,
  stopActiveAdAudio,
  STORAGE_BILLBOARD_FOLDER,
  UploadCancelledError,
  validateAudioFile,
  validatePhotoFile,
  validateVideoFile,
} from '../lib/mediaUpload.ts';
import type {
  AccountCategory,
  AdDurationUnit,
  AdMediaItem,
  AdMediaType,
  AdPlanDays,
  AdPosition,
  AdPresetSoundName,
  AdSoundType,
  AdZoneCategory,
  AppLanguage,
  AppSettingsConfig,
  BannerDocItem,
  BillboardAd,
  BillboardZonePricing,
  BlockedAttemptRecord,
  CategoryPriceMatrix,
  CielOuvertScheduleConfig,
  ConversationThread,
  DailyNayoReport,
  DepartmentItem,
  EspacePost,
  ExpertProfile,
  FirestoreDemandeRecord,
  FounderDurationKey,
  InvoiceRecord,
  MachineryItem,
  MachineryStatus,
  MaterialItem,
  MaterialOrder,
  MaterialOrderStatus,
  PaiementRecu,
  PartnerItem,
  PartnerPricingPlan,
  PartnerStatus,
  PaymentNumberEntry,
  PaymentOperator,
  PosterFormat,
  PosterTemplate,
  ProblemRequest,
  QuoteRequest,
  ReclamationRecord,
  ReclamationVerdict,
  SiteLanguage,
  SiteSettings,
  SosAlert,
  SubscriptionCategoryCode,
  SubscriptionPayment,
  UserAccount,
} from '../types.ts';
import { resolveSubscriptionConfig } from '../lib/currency.tsx';
import {
  CATEGORY_CODES,
  DEFAULT_CATEGORY_PRICING,
  DEFAULT_PAYMENT_NUMBERS,
  SUBSCRIPTION_CATEGORIES,
  computeRemainingCountdown,
  formatDateTimeExactCongo,
  getCategoryPriceForProfile,
  normalizeRefKey,
  resolvePaymentNumbers,
  sanitizeCategoryPricing,
  sanitizePaymentNumbers,
} from '../lib/currencyMath.ts';
import { AdminImpactDashboardPanel } from './AdminImpactDashboardPanel.tsx';
import { AdminProfileMap } from './AdminProfileMap.tsx';
import { AdminSecurityBansPanel } from './AdminSecurityBansPanel.tsx';
import { BillboardPanel } from './BillboardPanel.tsx';
import { ExpertAvatar } from './BrandVisuals.tsx';
import { AdminCmsVaultPanel } from './AdminCmsVaultPanel.tsx';
import { AdminStaffAndBossPanel } from './AdminStaffAndBossPanel.tsx';
import { BossCielOuvertEditor } from './BossCielOuvertEditor.tsx';
import { FounderAdminPanel, type AdminEmbeddedSitePage } from './FounderAdminPanel.tsx';
import type { AdminAccountRoleType } from '../lib/adminLiveBridge.ts';
import { getAdExactViews, getAdExactVoirClicks, getAdExactWhatsappClicks } from '../lib/pubViews.ts';
import { sanitizeSafeHttpUrl } from '../lib/security.ts';
import { NetflixVideoPlayer } from './NetflixVideoPlayer.tsx';

interface AdminDashboardProps {
  onDataChanged: () => void;
  onLogout: () => void;
  onAppSettingsUpdated?: (cfg: AppSettingsConfig) => void;
  onEnterClientMode?: (options?: { tab?: 'home' | 'experts' | 'market'; openStandby?: boolean }) => Promise<void> | void;
  onOpenSitePage?: (page: AdminEmbeddedSitePage) => void;
  onOpenStandbyTv?: () => void;
}

type AdminMenu =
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
  | 'boss-alerts';

type MemberTab = 'TOUS' | 'CLIENTS' | 'EXPERTS' | 'VENDEURS' | 'FOURNISSEURS' | 'POSTULANTS' | 'ENTREPRISES';
type MemberDateFilter = 'ALL' | 'TODAY' | 'YESTERDAY' | 'WEEK';
type SubscriptionTab = 'ACTIFS' | 'EN_ATTENTE' | 'EXPIRING_3D' | 'EXPIRED' | 'BLOCKED';

function formatDateTimeFr(iso?: string | null): string {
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

function getFounderDurations(lang: AppLanguage): Array<{ key: FounderDurationKey; label: string }> {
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

const ADMIN_I18N: Record<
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
    badge: 'COMPTE ADMINISTRATEUR NAYOPRO · CONTRÔLE TOTAL 100%',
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
      assistant: '15. Assistant + Rapport',
      settings: '16. Paramètres Site',
      visitors: '17. Visites du Site',
      'cms-public': '18. CMS Public (Site)',
      'private-vault': '19. Coffre Privé Admin',
      countries: '20. Gestion des Pays',
      'hierarchy-staff': '21. Hiérarchie & Employés',
      'identity-checks': '22. VÉRIFICATION IDENTITÉ',
      'boss-alerts': 'ALERTES BOSS',
      backups: 'SAUVEGARDES',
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
    badge: 'COMPTE ADMINISTRATEUR NAYOPRO · BOKONZI MOBIMBA 100%',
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
    badge: 'AKAUNTI YA MSIMAMIZI NAYOPRO · UDHIBITI KAMILI 100%',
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
    badge: 'NAYOPRO ADMIN ACCOUNT · 100% FULL CONTROL',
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
    badge: 'CONTA ADMINISTRADOR NAYOPRO · CONTROLO TOTAL 100%',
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
    badge: 'CUENTA ADMINISTRADOR NAYOPRO · CONTROL TOTAL 100%',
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

function getDefaultNayoReportQuestion(l: AppLanguage): string {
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

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onDataChanged,
  onLogout,
  onAppSettingsUpdated,
  onEnterClientMode,
  onOpenSitePage,
  onOpenStandbyTv,
}) => {
  const {
    lang,
    setLang,
    tr: siteTr,
    defaultLanguage,
    enabledLanguages,
    syncAdminLanguageConfig,
  } = useLanguage();
  const tr = ADMIN_I18N[lang] || ADMIN_I18N.fr;
  const { isLocked, runLocked } = useActionLock();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [serverVerifiedAdmin, setServerVerifiedAdmin] = useState(false);
  const [menu, setMenu] = useState<AdminMenu>('dashboard');
  const [inscrireShortcutTick, setInscrireShortcutTick] = useState(0);
  const [inscrireShortcutRole, setInscrireShortcutRole] = useState<AdminAccountRoleType>('CLIENT');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [visitorStats, setVisitorStats] = useState<VisitorStats | null>(null);
  const [broadcastInput, setBroadcastInput] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastsList, setBroadcastsList] = useState<BroadcastMessageRecord[]>([]);

  const { formatTriple } = useCurrency();

  // Notifications temps réel (polling 8s + cloche persistante)
  const [lastSeenCounts, setLastSeenCounts] = useState<{ users: number; drafts: number; problems: number } | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [bellSnapshot, setBellSnapshot] = useState<{ users: number; drafts: number; problems: number }>({
    users: 0,
    drafts: 0,
    problems: 0,
  });
  const convModalIdRef = useRef<string | null>(null);
  const dossierUserIdRef = useRef<string | null>(null);

  // Menu 2 : Membres, Filtres Date, Drafts Incomplets, Activation 10 durées & Paiements
  const [memberTab, setMemberTab] = useState<MemberTab>('TOUS');
  const [memberDateFilter, setMemberDateFilter] = useState<MemberDateFilter>('ALL');
  const [memberStatusFilter, setMemberStatusFilter] = useState<'ALL' | 'ACTIF' | 'EN ATTENTE' | 'BLOQUÉ' | 'SIGNALÉ'>('ALL');
  const [memberProvinceFilter, setMemberProvinceFilter] = useState<string>('ALL');
  const [showIncompleteDrafts, setShowIncompleteDrafts] = useState(true);
  const [revealedSecretIds, setRevealedSecretIds] = useState<Record<string, boolean>>({});
  const [resetCodeTarget, setResetCodeTarget] = useState<UserAccount | null>(null);
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [testAccountQuery, setTestAccountQuery] = useState('NAYO-CL-9121UX7');
  const [testAccountBusy, setTestAccountBusy] = useState(false);
  const [testAccountError, setTestAccountError] = useState<string | null>(null);
  const [testAccountInfo, setTestAccountInfo] = useState<{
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
  } | null>(null);
  const [testAccountCodeRevealed, setTestAccountCodeRevealed] = useState(false);
  const [testAccountResetInput, setTestAccountResetInput] = useState('');
  const [testAccountResetNotice, setTestAccountResetNotice] = useState<string | null>(null);
  const recentlyResetCodesRef = useRef<Record<string, string>>({});
  const [dossierLoading, setDossierLoading] = useState(false);
  const [dossierModal, setDossierModal] = useState<AdminMemberDossierResponse | null>(null);
  const [deleteConfirmUser, setDeleteConfirmUser] = useState<UserAccount | null>(null);
  const [bossCreateOpen, setBossCreateOpen] = useState(false);
  const [bossCreateBusy, setBossCreateBusy] = useState(false);
  const [bossCreateResult, setBossCreateResult] = useState<{
    matricule: string;
    codeSecret: string;
    tableNumber?: string;
    message: string;
  } | null>(null);
  const [bossForm, setBossForm] = useState({
    name: '',
    phone: '',
    email: '',
    roleChoice: 'VENDEUR' as 'CLIENT' | 'VENDEUR',
    shopName: '',
    commune: 'Gombe',
    province: 'Kinshasa',
    voterIdRef: '',
    secretCode: '',
    photoUrl: '',
    assignTable: true,
    formulaId: '10H' as '2H' | '6H' | '10H' | '24H',
    tableNumber: '',
  });

  // Modals Fondateur : Activation 10 durées, Validation Paiement, Blocage Définitif
  const [activationTargetUser, setActivationTargetUser] = useState<UserAccount | null>(null);
  const [activationDuration, setActivationDuration] = useState<FounderDurationKey>('1_MONTH');
  const [activationStartDate, setActivationStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [activationBusy, setActivationBusy] = useState(false);

  // BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ] — Interrupteur Maître Boss
  const [cielOuvertSchedule, setCielOuvertSchedule] = useState<CielOuvertScheduleConfig | null>(null);
  const [togglingCielOuvert, setTogglingCielOuvert] = useState(false);

  useEffect(() => {
    const syncSchedule = () => {
      api.getCielOuvertState()
        .then((res) => {
          if (res?.schedule) setCielOuvertSchedule(res.schedule);
        })
        .catch(() => {});
    };
    syncSchedule();
    window.addEventListener('nayopro_ciel_ouvert_updated', syncSchedule);
    return () => {
      window.removeEventListener('nayopro_ciel_ouvert_updated', syncSchedule);
    };
  }, []);

  const handleToggleCielOuvertMaster = async () => {
    try {
      setTogglingCielOuvert(true);
      const nextTarget = !cielOuvertSchedule?.enabled;
      const res = await api.adminToggleCielOuvert(nextTarget);
      setCielOuvertSchedule(res.schedule);
      const isClientOpen = Boolean(res.schedule.enabled) && Boolean(res.marketWindow?.isOpen);
      localStorage.setItem('nayopro_ciel_ouvert_active', isClientOpen ? 'true' : 'false');
      window.dispatchEvent(new Event('nayopro_ciel_ouvert_updated'));
      setActionNotice(
        res.schedule.enabled
          ? `BOUTON MARCHÉ CIEL OUVERT : ACTIVÉ — La programmation automatique (${res.schedule.dailyStartTime} - ${res.schedule.dailyEndTime} Kinshasa) est en vigueur.`
          : 'BOUTON MARCHÉ CIEL OUVERT : DÉSACTIVÉ — Le marché est immédiatement coupé pour tous les clients.'
      );
    } catch (e) {
      setActionError(e instanceof Error ? e.message : 'Erreur lors du basculement du marché Ciel Ouvert');
    } finally {
      setTogglingCielOuvert(false);
    }
  };

  const [paymentModalUser, setPaymentModalUser] = useState<UserAccount | null>(null);
  const [payOpInput, setPayOpInput] = useState<PaymentOperator>('M-Pesa');
  const [payAmountInput, setPayAmountInput] = useState('25000');
  const [payCurrencyInput, setPayCurrencyInput] = useState<'CDF' | 'USD' | 'EUR'>('CDF');
  const [payRefInput, setPayRefInput] = useState('');
  const [payDateInput, setPayDateInput] = useState(() => new Date().toISOString().slice(0, 10));
  const [payProofName, setPayProofName] = useState('');
  const [payProofDataUrl, setPayProofDataUrl] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  const [permBlockTargetUser, setPermBlockTargetUser] = useState<UserAccount | null>(null);
  const [permBlockReason, setPermBlockReason] = useState('Arnaque / Non-respect des Conditions NAYOPRO');

  // Menu 3 : Abonnements 5 onglets
  const [subTab, setSubTab] = useState<SubscriptionTab>('ACTIFS');

  // Menu 4 : Devis
  const [showArchivedQuotes, setShowArchivedQuotes] = useState(false);
  const [quoteDetailModal, setQuoteDetailModal] = useState<QuoteRequest | null>(null);
  const [quotePhotosModal, setQuotePhotosModal] = useState<QuoteRequest | null>(null);
  const [quoteCallPairModal, setQuoteCallPairModal] = useState<QuoteRequest | null>(null);
  const [showCreateQuote, setShowCreateQuote] = useState(false);
  const [newQuoteClientId, setNewQuoteClientId] = useState('');
  const [newQuoteProviderId, setNewQuoteProviderId] = useState('');
  const [newQuoteService, setNewQuoteService] = useState('');
  const [newQuoteAmount, setNewQuoteAmount] = useState('');
  const [newQuoteDesc, setNewQuoteDesc] = useState('');

  // Menu 5 : Factures + Paiements + Modèle Officiel
  const [showArchivedInvoices, setShowArchivedInvoices] = useState(false);
  const [showInvoiceTemplateEditor, setShowInvoiceTemplateEditor] = useState(false);
  const [invoicePdfModal, setInvoicePdfModal] = useState<InvoiceRecord | null>(null);
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [newInvClientId, setNewInvClientId] = useState('');
  const [newInvProviderId, setNewInvProviderId] = useState('');
  const [newInvService, setNewInvService] = useState('');
  const [newInvQty, setNewInvQty] = useState('1');
  const [newInvAmount, setNewInvAmount] = useState('');
  const [newInvMode, setNewInvMode] = useState<'Espèces' | 'Mobile Money' | 'Transfert Bancaire'>('Mobile Money');
  const [proofModalProvider, setProofModalProvider] = useState<{
    provider: ExpertProfile;
    payments: SubscriptionPayment[];
  } | null>(null);

  // Menu 6 : Commandes Matériaux
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | MaterialOrderStatus>('ALL');
  const [orderDetailModal, setOrderDetailModal] = useState<MaterialOrder | null>(null);

  // Menu 7 : Location Engins & Calendrier
  const [newMachName, setNewMachName] = useState('');
  const [newMachCategory, setNewMachCategory] = useState<MachineryItem['category']>('Bétonnière');
  const [newMachDayPrice, setNewMachDayPrice] = useState('');
  const [newMachHourPrice, setNewMachHourPrice] = useState('');
  const [newMachProvince, setNewMachProvince] = useState('Kinshasa');
  const [newMachCommune, setNewMachCommune] = useState('Gombe');
  const [newMachOperator, setNewMachOperator] = useState(true);
  const [newMachDesc, setNewMachDesc] = useState('');
  const [newMachPhoto, setNewMachPhoto] = useState('');
  const [creatingMach, setCreatingMach] = useState(false);
  const [rentTargetMach, setRentTargetMach] = useState<MachineryItem | null>(null);
  const [rentStartDate, setRentStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rentEndDate, setRentEndDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [rentClientName, setRentClientName] = useState('');
  const [rentClientPhone, setRentClientPhone] = useState('');
  const [rentProvince, setRentProvince] = useState('Kinshasa');
  const [rentCommune, setRentCommune] = useState('Gombe');
  const [rentNotes, setRentNotes] = useState('');
  const [rentError, setRentError] = useState<string | null>(null);
  const [rentBusy, setRentBusy] = useState(false);
  const [calendarMach, setCalendarMach] = useState<MachineryItem | null>(null);

  // Menu 8 : Panneau Publicitaire Unifié (1 seul formulaire, max 5 photos 100px, vidéo 500Mo/5min, son/voix, durée, anti-doublon)
  const [firestoreBillboardAds, setFirestoreBillboardAds] = useState<BillboardAd[]>([]);
  const [firestoreAdsSynced, setFirestoreAdsSynced] = useState<boolean>(false);
  const [selectedPhotos, setSelectedPhotos] = useState<Array<{ id: string; file: File; previewUrl: string }>>([]);
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [selectedPhotoPreviewUrl, setSelectedPhotoPreviewUrl] = useState<string>('');
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [selectedVideoDurationSec, setSelectedVideoDurationSec] = useState<number>(15);
  const [adLien, setAdLien] = useState('');
  const [adSoundChoice, setAdSoundChoice] = useState<'vide' | 'voix_boss' | 'musique' | 'son_pret'>('vide');
  const [selectedAudioFile, setSelectedAudioFile] = useState<File | null>(null);
  const [selectedAudioDurationSec, setSelectedAudioDurationSec] = useState<number>(0);
  const [adAudioError, setAdAudioError] = useState<string | null>(null);
  const [selectedPresetSound, setSelectedPresetSound] = useState<AdPresetSoundName>('Aucun');
  const [voiceRecorderTarget, setVoiceRecorderTarget] = useState<'create' | 'edit' | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecordingSeconds, setVoiceRecordingSeconds] = useState(0);
  const [voiceMicError, setVoiceMicError] = useState<string | null>(null);
  const [recordedVoicePreviewUrl, setRecordedVoicePreviewUrl] = useState('');
  const [recordedVoiceFile, setRecordedVoiceFile] = useState<File | null>(null);
  const [recordedVoiceDurationSec, setRecordedVoiceDurationSec] = useState(0);
  const [recordedVoiceKept, setRecordedVoiceKept] = useState(false);
  const [isPlayingVoicePreview, setIsPlayingVoicePreview] = useState(false);
  const [adHasExpiration, setAdHasExpiration] = useState(false);
  const [adDurationNumber, setAdDurationNumber] = useState('7');
  const [adDurationUnit, setAdDurationUnit] = useState<AdDurationUnit>('Jours');
  const [extendingAdId, setExtendingAdId] = useState<string | null>(null);
  const [extendNombreInput, setExtendNombreInput] = useState('7');
  const [extendUniteInput, setExtendUniteInput] = useState<AdDurationUnit>('Jours');
  const [extendingAdBusy, setExtendingAdBusy] = useState(false);
  const [previewAdAudioPlaying, setPreviewAdAudioPlaying] = useState(false);
  const publishingAdRef = useRef<boolean>(false);
  const recentPublishedMapRef = useRef<Map<string, number>>(new Map());
  const selectedPhotoPreviewRef = useRef<string>('');
  const selectedPhotosRef = useRef<Array<{ id: string; file: File; previewUrl: string }>>([]);
  const editPhotoPreviewRef = useRef<string>('');
  const editNewPhotosRef = useRef<Array<{ id: string; file: File; previewUrl: string }>>([]);
  const recordedVoicePreviewRef = useRef<string>('');
  const voiceMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceDurationTickRef = useRef<number>(0);
  const voicePreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const presetAudioTestRef = useRef<HTMLAudioElement | null>(null);
  const [loadingEditAdId, setLoadingEditAdId] = useState<string | null>(null);
  const [savingEditAd, setSavingEditAd] = useState(false);
  const [adPublisherMode, setAdPublisherMode] = useState<'EXTERNE' | 'COMPTE'>('EXTERNE');
  const [adNomSociete, setAdNomSociete] = useState('');
  const [adFormError, setAdFormError] = useState<string | null>(null);
  const [adFormSuccess, setAdFormSuccess] = useState<string | null>(null);
  const [adListFilter, setAdListFilter] = useState<'ALL' | 'EXTERNE' | 'COMPTE'>('ALL');
  const [refreshingAds, setRefreshingAds] = useState(false);
  const [adClientSearch, setAdClientSearch] = useState('');
  const [adTargetUserId, setAdTargetUserId] = useState('');
  const [adMediaType, setAdMediaType] = useState<AdMediaType>('PHOTO');
  const [adMediaItems, setAdMediaItems] = useState<AdMediaItem[]>([]);
  const [draftAdPreviewOpen, setDraftAdPreviewOpen] = useState(false);
  const [draftPreviewIdx, setDraftPreviewIdx] = useState(0);
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adPhoto, setAdPhoto] = useState('');
  const [adVideo, setAdVideo] = useState('');
  const [adVideoDuration, setAdVideoDuration] = useState<number | undefined>(undefined);
  const [adVideoError, setAdVideoError] = useState<string | null>(null);
  const [adUploadProgress, setAdUploadProgress] = useState<number | null>(null);
  const [adUploading, setAdUploading] = useState(false);
  const [adUploadLabel, setAdUploadLabel] = useState<string | null>(null);
  const [adUploadSuccessMsg, setAdUploadSuccessMsg] = useState<string | null>(null);
  const [firebaseAdminConnected, setFirebaseAdminConnected] = useState<boolean>(() => isFirebaseAdminSignedIn());
  const [adminStatusReport, setAdminStatusReport] = useState<AdminAuthStatusReport | null>(null);
  const [checkingAdminStatus, setCheckingAdminStatus] = useState(false);
  const [resettingAdminCache, setResettingAdminCache] = useState(false);
  // Synchronisation temps réel unique (ref-counted onSnapshot, auto-unsubscribe)
  // pour Clients, Produits, Commandes et Points dès que l'admin est connecté.
  const liveClientsSync = useFirestoreSync('utilisateurs', { enabled: firebaseAdminConnected, limitCount: 250 });
  const liveProduitsSync = useFirestoreSync('produits_marche', { enabled: firebaseAdminConnected, limitCount: 250 });
  const liveCommandesSync = useFirestoreSync('commandes', { enabled: firebaseAdminConnected, limitCount: 250 });
  const livePointsSync = useFirestoreSync('points', { enabled: firebaseAdminConnected, limitCount: 250 });

  useEffect(() => {
    if (!firebaseAdminConnected || !liveClientsSync.lastSyncedAt || liveClientsSync.data.length === 0) return;
    setData((prev) => {
      if (!prev) return prev;
      const byId = new Map<string, UserAccount>();
      for (const u of (prev.users || [])) {
        if (u?.id) byId.set(u.id, u);
      }
      for (const docItem of liveClientsSync.data) {
        if (!docItem?.id) continue;
        const existing = byId.get(docItem.id);
        const rawSuspended =
          typeof docItem.suspended === 'boolean'
            ? docItem.suspended
            : typeof docItem.suspendu === 'boolean'
              ? docItem.suspendu
              : typeof docItem.blocked === 'boolean'
                ? docItem.blocked
                : typeof docItem.statut === 'string' && /BLOQU|BLOCK|SUSPEND/i.test(docItem.statut)
                  ? true
                  : typeof docItem.status === 'string' && /BLOQU|BLOCK|SUSPEND/i.test(docItem.status)
                    ? true
                    : typeof docItem.active === 'boolean'
                      ? !docItem.active
                      : existing?.suspended;
        if (existing) {
          byId.set(docItem.id, {
            ...existing,
            ...(typeof rawSuspended === 'boolean'
              ? { suspended: rawSuspended, suspendu: rawSuspended }
              : {}),
            ...(typeof docItem.name === 'string' && docItem.name.trim() ? { name: docItem.name } : {}),
            ...(typeof docItem.nom === 'string' && docItem.nom.trim() ? { name: docItem.nom } : {}),
            ...(typeof docItem.phone === 'string' && docItem.phone.trim() ? { phone: docItem.phone } : {}),
            ...(typeof docItem.email === 'string' && docItem.email.trim() ? { email: docItem.email } : {}),
          });
        }
      }
      return { ...prev, users: Array.from(byId.values()) };
    });
  }, [firebaseAdminConnected, liveClientsSync.lastSyncedAt, liveClientsSync.data]);

  useEffect(() => {
    if (!firebaseAdminConnected || !liveProduitsSync.lastSyncedAt || liveProduitsSync.data.length === 0) return;
    setData((prev) => {
      if (!prev) return prev;
      const byId = new Map<string, MaterialItem>();
      for (const m of (prev.materials || [])) {
        if (m?.id) byId.set(m.id, m);
      }
      for (const docItem of liveProduitsSync.data) {
        if (!docItem?.id) continue;
        const existing = byId.get(docItem.id);
        if (existing) {
          byId.set(docItem.id, {
            ...existing,
            ...(typeof docItem.name === 'string' && docItem.name.trim() ? { name: docItem.name } : {}),
            ...(typeof docItem.inStock === 'boolean' ? { inStock: docItem.inStock } : {}),
            ...(typeof docItem.priceCdf === 'number' ? { priceCdf: docItem.priceCdf } : {}),
            ...(typeof docItem.unit === 'string' ? { unit: docItem.unit } : {}),
          });
        }
      }
      return { ...prev, materials: Array.from(byId.values()) };
    });
  }, [firebaseAdminConnected, liveProduitsSync.lastSyncedAt, liveProduitsSync.data]);

  useEffect(() => {
    if (!firebaseAdminConnected || !liveCommandesSync.lastSyncedAt || liveCommandesSync.data.length === 0) return;
    setData((prev) => {
      if (!prev) return prev;
      const byId = new Map<string, MaterialOrder>();
      for (const ord of (prev.materialOrders || [])) {
        if (ord?.id) byId.set(ord.id, ord);
      }
      for (const docItem of liveCommandesSync.data) {
        if (!docItem?.id) continue;
        const existing = byId.get(docItem.id);
        const realStatus =
          typeof docItem.status === 'string'
            ? docItem.status
            : typeof docItem.statut === 'string'
              ? docItem.statut
              : undefined;
        if (existing) {
          byId.set(docItem.id, {
            ...existing,
            ...(realStatus ? { status: realStatus as MaterialOrder['status'] } : {}),
          });
        }
      }
      return { ...prev, materialOrders: Array.from(byId.values()) };
    });
  }, [firebaseAdminConnected, liveCommandesSync.lastSyncedAt, liveCommandesSync.data]);

  useEffect(() => {
    if (!firebaseAdminConnected || !livePointsSync.lastSyncedAt) return;
    // Hook maintenu actif sur la collection points via le registre partagé.
  }, [firebaseAdminConnected, livePointsSync.lastSyncedAt]);

  const adUploadAbortRef = useRef<AbortController | null>(null);
  const [adPosition, setAdPosition] = useState<AdPosition>('HAUT');
  const [adDuration, setAdDuration] = useState<AdPlanDays>(30);
  const [adPriceLabel, setAdPriceLabel] = useState('');
  const [adStartDate, setAdStartDate] = useState('');
  const [adEndDate, setAdEndDate] = useState('');
  const [adTargetBlock, setAdTargetBlock] = useState<'market' | 'experts' | 'companies' | 'jobs'>('experts');
  const [adScope, setAdScope] = useState<'RDC' | 'PROVINCE' | 'COMMUNE'>('RDC');
  const [adProvince, setAdProvince] = useState('Kinshasa');
  const [adCommune, setAdCommune] = useState('Gombe');
  const [adsSubTab, setAdsSubTab] = useState<'list' | 'impact'>('list');
  const [adZoneSecrete, setAdZoneSecrete] = useState<AdZoneCategory>('INTERNATIONAL');
  const [adProvinceSecrete, setAdProvinceSecrete] = useState('Kinshasa');
  const [adPaysSecret, setAdPaysSecret] = useState('RDC');
  const [adVilleSecrete, setAdVilleSecrete] = useState('');
  const [adWhatsapp, setAdWhatsapp] = useState('');
  const [adInitialStatus, setAdInitialStatus] = useState<'ACTIVE' | 'EN PAUSE'>('ACTIVE');
  const [showCreateAdForm, setShowCreateAdForm] = useState(true);
  const [adPinnedTop, setAdPinnedTop] = useState(true);
  const [creatingAd, setCreatingAd] = useState(false);
  const [editingAd, setEditingAd] = useState<{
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
    province_secrete: string;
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
  } | null>(null);
  const [previewAdModal, setPreviewAdModal] = useState<BillboardAd | null>(null);
  const [previewAdCarouselIdx, setPreviewAdCarouselIdx] = useState(0);
  const [adminPreviewVideoMuted, setAdminPreviewVideoMuted] = useState(true);
  const [likersAdModal, setLikersAdModal] = useState<BillboardAd | null>(null);

  // Menu 9 : Partenaires de Confiance (Pouvoir Total)
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerSubtitle, setNewPartnerSubtitle] = useState('');
  const [newPartnerWhatsapp, setNewPartnerWhatsapp] = useState('');
  const [newPartnerUrl, setNewPartnerUrl] = useState('');
  const [newPartnerStart, setNewPartnerStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPartnerEnd, setNewPartnerEnd] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [newPartnerPlan, setNewPartnerPlan] = useState<PartnerPricingPlan>('MONTH_150K');
  const [newPartnerPriceCdf, setNewPartnerPriceCdf] = useState<number>(150000);
  const [newPartnerLogo, setNewPartnerLogo] = useState('');
  const [savingPartner, setSavingPartner] = useState(false);
  const [editingPartner, setEditingPartner] = useState<PartnerItem | null>(null);
  const [replacePartnerTarget, setReplacePartnerTarget] = useState<PartnerItem | null>(null);
  const [replaceName, setReplaceName] = useState('');
  const [replaceSubtitle, setReplaceSubtitle] = useState('');
  const [replaceWhatsapp, setReplaceWhatsapp] = useState('');
  const [replaceUrl, setReplaceUrl] = useState('');
  const [replaceStart, setReplaceStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [replaceEnd, setReplaceEnd] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [replaceLogo, setReplaceLogo] = useState('');

  // Menu 10 : Demandes Photo Problème
  const [problemFilter, setProblemFilter] = useState<'ALL' | ProblemRequest['status']>('ALL');
  const [problemAssignSelections, setProblemAssignSelections] = useState<Record<string, string>>({});
  const [problemZoomPhoto, setProblemZoomPhoto] = useState<string | null>(null);

  // Menu 11 : Générateur d'Affiches Haute Résolution
  const posterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [posterTemplate, setPosterTemplate] = useState<PosterTemplate>('RECHERCHE_EXPERT');
  const [posterFormat, setPosterFormat] = useState<PosterFormat>('1080x1080');
  const [posterTitle, setPosterTitle] = useState("Besoin d'un Expert Qualifié à Kinshasa ?");
  const [posterSubtitle, setPosterSubtitle] = useState('Plombier, Électricien, Maçon, Frigoriste vérifiés et disponibles 7j/7.');
  const [posterPriceLabel, setPosterPriceLabel] = useState('');
  const [posterWhatsapp, setPosterWhatsapp] = useState('+243 821 338 794');
  const [posterMatricule, setPosterMatricule] = useState('NAYOPRO-RDC');
  const [posterPhotoDataUrl, setPosterPhotoDataUrl] = useState('');
  const [posterPreviewUrl, setPosterPreviewUrl] = useState('');
  const [posterBusy, setPosterBusy] = useState(false);

  // Menu 6 : Catalogue (Départements / Services / Produits)
  const [catalogTab, setCatalogTab] = useState<'departments' | 'services' | 'products'>('departments');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptDesc, setNewDeptDesc] = useState('');
  const [newDeptServices, setNewDeptServices] = useState('');
  const [newDeptPrice, setNewDeptPrice] = useState('');
  const [newDeptProvince, setNewDeptProvince] = useState('Kinshasa');
  const [newDeptCommune, setNewDeptCommune] = useState('Toutes');
  const [newDeptPhoto, setNewDeptPhoto] = useState('');
  const [newDeptPriority, setNewDeptPriority] = useState(false);
  const [editingDept, setEditingDept] = useState<{
    id: string;
    name: string;
    description: string;
    services: string;
    priority: boolean;
    basePriceCdf: string;
    province: string;
    commune: string;
    photoDataUrl: string;
  } | null>(null);
  const [serviceDeptTargetId, setServiceDeptTargetId] = useState('dept-01');
  const [newServiceInput, setNewServiceInput] = useState('');
  const [newMatName, setNewMatName] = useState('');
  const [newMatPrice, setNewMatPrice] = useState('');
  const [newMatUnit, setNewMatUnit] = useState('Unité');
  const [newMatSupplier, setNewMatSupplier] = useState('NAYOPRO Marché');
  const [newMatPhone, setNewMatPhone] = useState('');
  const [newMatProvince, setNewMatProvince] = useState('Kinshasa');
  const [newMatCommune, setNewMatCommune] = useState('Gombe');
  const [newMatCategory, setNewMatCategory] = useState('Matériaux');
  const [newMatDesc, setNewMatDesc] = useState('');
  const [newMatPhoto, setNewMatPhoto] = useState('');
  const [newMatVideo, setNewMatVideo] = useState('');
  const [matUploading, setMatUploading] = useState(false);
  const [matUploadProgress, setMatUploadProgress] = useState<number | null>(null);
  const [matUploadLabel, setMatUploadLabel] = useState<string | null>(null);
  const [editingMat, setEditingMat] = useState<MaterialItem | null>(null);

  // Édition complète d'un Membre / Expert / Vendeur / Entreprise
  const [editingMember, setEditingMember] = useState<{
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
  } | null>(null);
  const [memberUploading, setMemberUploading] = useState(false);
  const [memberUploadProgress, setMemberUploadProgress] = useState<number | null>(null);
  const [memberUploadLabel, setMemberUploadLabel] = useState<string | null>(null);
  const [savingMemberEdit, setSavingMemberEdit] = useState(false);

  // Menu 7 : Espace NAYO
  const [espaceReplyDrafts, setEspaceReplyDrafts] = useState<Record<string, string>>({});
  const [espaceDetailModal, setEspaceDetailModal] = useState<EspacePost | null>(null);
  const [newEspaceOpen, setNewEspaceOpen] = useState(false);
  const [newEspaceType, setNewEspaceType] = useState<EspacePost['type']>('TRAVAIL');
  const [newEspaceTitle, setNewEspaceTitle] = useState('');
  const [newEspaceDesc, setNewEspaceDesc] = useState('');
  const [newEspaceProvince, setNewEspaceProvince] = useState('Kinshasa');
  const [newEspaceCommune, setNewEspaceCommune] = useState('Gombe');
  const [newEspacePriceCdf, setNewEspacePriceCdf] = useState('');
  const [newEspacePhotoUrl, setNewEspacePhotoUrl] = useState('');
  const [newEspaceVideoUrl, setNewEspaceVideoUrl] = useState('');
  const [espaceUploading, setEspaceUploading] = useState(false);
  const [espaceUploadProgress, setEspaceUploadProgress] = useState<number | null>(null);
  const [editingEspacePost, setEditingEspacePost] = useState<{
    id: string;
    type: EspacePost['type'];
    title: string;
    description: string;
    province: string;
    commune: string;
    priceCdf: string;
    photoDataUrl: string;
    videoUrl: string;
  } | null>(null);

  // Menu 8 : SOS + Sécurité + Traçabilité + Emploi
  const [convFilter, setConvFilter] = useState<'all' | 'suspect' | 'reported'>('all');
  const [conversationModal, setConversationModal] = useState<ConversationThread | null>(null);
  const [sosMapModal, setSosMapModal] = useState<SosAlert | null>(null);
  const [runningCleanup, setRunningCleanup] = useState(false);
  const [downloadingTrace, setDownloadingTrace] = useState(false);

  // Menu 9 : Assistant NAYO + Rapport Quotidien
  const [dailyReport, setDailyReport] = useState<DailyNayoReport | null>(null);
  const [reportQuestion, setReportQuestion] = useState(
    () => getDefaultNayoReportQuestion(lang)
  );
  const reportQuestionCustomRef = useRef(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [selectedMissingDeptId, setSelectedMissingDeptId] = useState<Record<string, string>>({});

  // Menu 13 : Paramètres du Site, Devises, Photo Prioritaire, Banners & Partners
  const [settingsForm, setSettingsForm] = useState<SiteSettings>(INITIAL_SITE_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);
  const [maxPriceFilterInput, setMaxPriceFilterInput] = useState(String(DEFAULT_MAX_PRICE_FILTER));
  const [usdRateInput, setUsdRateInput] = useState('2300');
  const [eurRateInput, setEurRateInput] = useState('2650');
  const [savingRates, setSavingRates] = useState(false);
  const [savingAppSettings, setSavingAppSettings] = useState(false);
  const [priceExpertInput, setPriceExpertInput] = useState('10000');
  const [priceVendeurInput, setPriceVendeurInput] = useState('10000');
  const [priceFournisseurInput, setPriceFournisseurInput] = useState('15000');
  const [priceEntrepriseInput, setPriceEntrepriseInput] = useState('25000');
  const [mpesaNumberInput, setMpesaNumberInput] = useState('+243 821 338 794');
  const [mpesaNameInput, setMpesaNameInput] = useState('NAYOPRO / Direction');
  const [globalMsgTitleInput, setGlobalMsgTitleInput] = useState("Période gratuite jusqu'en Janvier");
  const [globalMsgSubtitleInput, setGlobalMsgSubtitleInput] = useState("Inscription gratuite - Abonnement payant à partir de Janvier");
  const [globalMsgEnabledInput, setGlobalMsgEnabledInput] = useState(true);
  const [savingPricingRates, setSavingPricingRates] = useState(false);
  const [countryStatuses, setCountryStatuses] = useState<Record<string, CountryRestrictionStatus>>({});
  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const [countryFilterStatus, setCountryFilterStatus] = useState<'ALL' | CountryRestrictionStatus>('ALL');
  const [savingBlockedCountries, setSavingBlockedCountries] = useState(false);
  const [updatingCountryCode, setUpdatingCountryCode] = useState<string | null>(null);

  // 3 sécurités supplémentaires : Sauvegardes 30j + Alertes temps réel Boss + Question secrète 2FA
  const [backupMeta, setBackupMeta] = useState<{
    backupDirName: string;
    scheduleLabel: string;
    retentionMax: number;
    backups: Array<{
      filename: string;
      createdAt: string;
      sizeBytes: number;
      reason: string;
      counts: {
        users: number;
        providers: number;
        orders: number;
        cielOuvertOrders: number;
        blockedCountries: number;
      };
    }>;
  } | null>(null);
  const [loadingBackups, setLoadingBackups] = useState(false);
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [confirmRestoreFilename, setConfirmRestoreFilename] = useState<string | null>(null);
  const [restoringFilename, setRestoringFilename] = useState<string | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [bossAlertsData, setBossAlertsData] = useState<{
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
  } | null>(null);
  const [loadingBossAlerts, setLoadingBossAlerts] = useState(false);
  const [testingBossChannels, setTestingBossChannels] = useState(false);
  const [blockingAlertIp, setBlockingAlertIp] = useState<string | null>(null);
  const [bossAlertFeedback, setBossAlertFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [recoveryQuestionDraft, setRecoveryQuestionDraft] = useState('Quel est le nom de votre plateforme mondiale ?');
  const [recoveryAnswerDraft, setRecoveryAnswerDraft] = useState('');
  const [savingRecovery2fa, setSavingRecovery2fa] = useState(false);

  // Réglages Email Boss (Base de données — priorité 1, variable d'env — priorité 2)
  const [bossEmailSettings, setBossEmailSettings] = useState<{
    source: 'database' | 'environment' | 'none';
    sourceLabel: string;
    hasKey: boolean;
    maskedKey: string;
    fromEmail: string;
    dbConfigured: boolean;
    envConfigured: boolean;
    updatedAt?: string | null;
    updatedBy?: string | null;
  } | null>(null);
  const [bossEmailKeyDraft, setBossEmailKeyDraft] = useState('');
  const [bossEmailFromDraft, setBossEmailFromDraft] = useState('contact@nayopro.pro');
  const [savingBossEmailSettings, setSavingBossEmailSettings] = useState(false);
  const [testingBossEmailSettings, setTestingBossEmailSettings] = useState(false);
  const [bossEmailFeedback, setBossEmailFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const refreshBackupsList = async () => {
    setLoadingBackups(true);
    try {
      const res = await api.adminListBackups();
      setBackupMeta({
        backupDirName: res.backupDirName,
        scheduleLabel: res.scheduleLabel,
        retentionMax: res.retentionMax,
        backups: res.backups || [],
      });
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Erreur chargement sauvegardes.' });
    } finally {
      setLoadingBackups(false);
    }
  };

  const refreshBossAlerts = async () => {
    setLoadingBossAlerts(true);
    try {
      const res = await api.adminGetBossAlerts();
      setBossAlertsData({
        recoveryQuestion: res.recoveryQuestion,
        recoveryAnswerConfigured: res.recoveryAnswerConfigured,
        channels: res.channels,
        alerts: res.alerts || [],
        blockedIps: res.blockedIps || [],
      });
      if (res.recoveryQuestion) {
        setRecoveryQuestionDraft(res.recoveryQuestion);
      }
      if (res.bossEmailSettings) {
        setBossEmailSettings(res.bossEmailSettings);
        if (res.bossEmailSettings.fromEmail) {
          setBossEmailFromDraft(res.bossEmailSettings.fromEmail);
        }
      }
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Erreur chargement alertes Boss.' });
    } finally {
      setLoadingBossAlerts(false);
    }
  };

  const handleTestBossChannels = async () => {
    setTestingBossChannels(true);
    setBossAlertFeedback(null);
    try {
      const res = await api.adminTestBossChannels();
      setBossAlertsData((prev) => (prev ? { ...prev, channels: res.channels } : prev));
      setBossAlertFeedback({
        kind: res.results.email.status === 'sent' ? 'ok' : 'err',
        text: `Résultat test serveur — Email: ${res.results.email.status.toUpperCase()} (${res.results.email.reason})`,
      });
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Erreur test des canaux.' });
    } finally {
      setTestingBossChannels(false);
    }
  };

  useEffect(() => {
    if (menu === 'backups') {
      void refreshBackupsList();
    } else if (menu === 'boss-alerts') {
      void refreshBossAlerts();
    }
  }, [menu]);

  const handleCreateManualBackup = async () => {
    setCreatingBackup(true);
    setBackupFeedback(null);
    try {
      const res = await api.adminCreateVaultBackup();
      setBackupFeedback({ kind: 'ok', text: `Sauvegarde créée : ${res.filename}` });
      await refreshBackupsList();
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Impossible de créer la sauvegarde.' });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleDownloadBackupFile = async (filename: string) => {
    setBackupFeedback(null);
    try {
      await api.adminDownloadBackup(filename);
      setBackupFeedback({ kind: 'ok', text: `Téléchargement lancé : ${filename}` });
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Téléchargement impossible.' });
    }
  };

  const handleConfirmRestoreBackup = async (filename: string) => {
    setRestoringFilename(filename);
    setBackupFeedback(null);
    try {
      const res = await api.adminRestoreVaultBackup(filename);
      setConfirmRestoreFilename(null);
      setBackupFeedback({
        kind: 'ok',
        text: `Restauration réussie depuis ${res.restoredFrom}. Copie de sécurité préalable : ${res.preRestoreBackup}.`,
      });
      await refreshBackupsList();
    } catch (err) {
      setBackupFeedback({ kind: 'err', text: (err as Error).message || 'Erreur lors de la restauration.' });
    } finally {
      setRestoringFilename(null);
    }
  };

  const handleBlockIpFromBossAlert = async (ip: string, alertId?: string) => {
    setBlockingAlertIp(ip);
    setBossAlertFeedback(null);
    try {
      await api.adminBlockIpFromAlert(ip, alertId);
      setBossAlertFeedback({ kind: 'ok', text: `IP ${ip} bloquée immédiatement pour 24 heures.` });
      await refreshBossAlerts();
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Impossible de bloquer cette IP.' });
    } finally {
      setBlockingAlertIp(null);
    }
  };

  const handleSave2faRecovery = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRecovery2fa(true);
    setBossAlertFeedback(null);
    try {
      const res = await api.adminUpdate2faRecovery(recoveryQuestionDraft.trim(), recoveryAnswerDraft.trim());
      setRecoveryAnswerDraft('');
      setBossAlertFeedback({ kind: 'ok', text: `Question secrète enregistrée : "${res.question}"` });
      await refreshBossAlerts();
    } catch (err) {
      setBossAlertFeedback({ kind: 'err', text: (err as Error).message || 'Erreur enregistrement question secrète.' });
    } finally {
      setSavingRecovery2fa(false);
    }
  };

  const handleSaveBossEmailSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingBossEmailSettings(true);
    setBossEmailFeedback(null);
    try {
      const res = await api.adminUpdateBossEmailSettings({
        resendApiKey: bossEmailKeyDraft.trim(),
        resendFromEmail: bossEmailFromDraft.trim() || 'contact@nayopro.pro',
      });
      setBossEmailKeyDraft('');
      setBossEmailFeedback({
        kind: 'ok',
        text: res.message || `Clé Email enregistrée en base (${res.maskedKey}) · Expéditeur : ${res.fromEmail}.`,
      });
      await refreshBossAlerts();
    } catch (err) {
      setBossEmailFeedback({
        kind: 'err',
        text: (err as Error).message || 'Erreur lors de l’enregistrement des réglages Email.',
      });
    } finally {
      setSavingBossEmailSettings(false);
    }
  };

  const handleTestBossEmailSettings = async () => {
    setTestingBossEmailSettings(true);
    setBossEmailFeedback(null);
    try {
      const res = await api.adminTestBossEmailSettings();
      setBossEmailFeedback({
        kind: 'ok',
        text: res.message || 'Email test envoyé avec succès !',
      });
      await refreshBossAlerts();
    } catch (err) {
      setBossEmailFeedback({
        kind: 'err',
        text: (err as Error).message || 'Échec de l’envoi de l’email test.',
      });
    } finally {
      setTestingBossEmailSettings(false);
    }
  };
  const [capturePreviewPayment, setCapturePreviewPayment] = useState<SubscriptionPayment | null>(null);
  const [paymentDecisionBusyId, setPaymentDecisionBusyId] = useState<string | null>(null);
  const [defaultLanguageInput, setDefaultLanguageInput] = useState<SiteLanguage>(defaultLanguage || 'fr');
  const [enabledLanguagesInput, setEnabledLanguagesInput] = useState<SiteLanguage[]>(
    enabledLanguages && enabledLanguages.length > 0 ? enabledLanguages : ['fr', 'en', 'ln', 'sw', 'pt', 'es']
  );
  const [savingLanguageSettings, setSavingLanguageSettings] = useState(false);

  // Point 4 : Matrice des 12 prix (4 profils x 3 catégories A, B, C en CDF)
  const [categoryPricingState, setCategoryPricingState] = useState<CategoryPriceMatrix>(DEFAULT_CATEGORY_PRICING);

  // V5 : Prix Panneau Publicitaire par Zone (CDF uniquement) + Mode Client
  const [adZonePricing, setAdZonePricing] = useState<BillboardZonePricing>(DEFAULT_PUB_ZONE_PRICING);
  const [savingAdZonePricing, setSavingAdZonePricing] = useState(false);
  const [enteringClientMode, setEnteringClientMode] = useState(false);

  // Point 6 : Gestionnaire des Numéros de Paiement Officiels (Firestore parametres/payment_numbers)
  const [paymentNumbersList, setPaymentNumbersList] = useState<PaymentNumberEntry[]>(DEFAULT_PAYMENT_NUMBERS);
  const [newOpName, setNewOpName] = useState<PaymentNumberEntry['operator']>('Airtel Money');
  const [newOpPhone, setNewOpPhone] = useState('');
  const [newOpAccountName, setNewOpAccountName] = useState('');
  const [savingPaymentNumbers, setSavingPaymentNumbers] = useState(false);

  // Point 10 : Outil Vérifier une Référence
  const [verifyRefInput, setVerifyRefInput] = useState('');
  const [verifyRefResult, setVerifyRefResult] = useState<{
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
  } | null>(null);
  const [verifyingRef, setVerifyingRef] = useState(false);

  // Point 11 : Journal des tentatives bloquées en direct
  const [firestoreBlockedAttempts, setFirestoreBlockedAttempts] = useState<BlockedAttemptRecord[]>([]);
  const [firestoreAbonnements, setFirestoreAbonnements] = useState<SubscriptionPayment[]>([]);

  // Section 20 & 21 : Base paiements_recus (Lecteur SMS Android), Réclamations & Vérification Firebase
  const [firestorePaiementsRecus, setFirestorePaiementsRecus] = useState<PaiementRecu[]>([]);
  const [firestoreReclamations, setFirestoreReclamations] = useState<ReclamationRecord[]>([]);
  const [reclamationQuery, setReclamationQuery] = useState('');
  const [reclamationBusy, setReclamationBusy] = useState(false);
  const [reclamationNotes, setReclamationNotes] = useState('');
  const [reclamationProofPreview, setReclamationProofPreview] = useState<string | null>(null);
  const [reclamationResult, setReclamationResult] = useState<{
    query: string;
    leftAbonnements: SubscriptionPayment[];
    rightPaiementsRecus: PaiementRecu[];
    blockedAttempts: BlockedAttemptRecord[];
    matchedUser: UserAccount | null;
    matchedProvider: ExpertProfile | null;
    suggestedVerdict: ReclamationVerdict;
    exactSmsMatch: PaiementRecu | null;
  } | null>(null);
  const [smsMontantInput, setSmsMontantInput] = useState('');
  const [smsRefInput, setSmsRefInput] = useState('');
  const [smsPayeurInput, setSmsPayeurInput] = useState('');
  const [smsOpInput, setSmsOpInput] = useState<PaymentOperator>('M-Pesa');
  const [smsRawInput, setSmsRawInput] = useState('');
  const [smsSaving, setSmsSaving] = useState(false);
  const [checkingFirebaseReady, setCheckingFirebaseReady] = useState(false);
  const [firebaseReadinessBanner, setFirebaseReadinessBanner] = useState<{
    message: string;
    details: string[];
  } | null>(null);

  // Point 14 : Assistance Membre - Créer un compte pour lui et l'activer immédiatement
  const [showCreateMemberModal, setShowCreateMemberModal] = useState(false);
  const [createMemName, setCreateMemName] = useState('');
  const [createMemPhone, setCreateMemPhone] = useState('');
  const [createMemRole, setCreateMemRole] = useState<'PRESTATAIRE' | 'ENTREPRISE'>('PRESTATAIRE');
  const [createMemAccountCat, setCreateMemAccountCat] = useState<AccountCategory>('EXPERT');
  const [createMemProfession, setCreateMemProfession] = useState('');
  const [createMemProvince, setCreateMemProvince] = useState('Kinshasa');
  const [createMemCommune, setCreateMemCommune] = useState('Gombe');
  const [createMemCatCode, setCreateMemCatCode] = useState<SubscriptionCategoryCode>('C');
  const [createMemOperator, setCreateMemOperator] = useState<PaymentOperator>('M-Pesa');
  const [createMemAmountCdf, setCreateMemAmountCdf] = useState('10000');
  const [createMemTxRef, setCreateMemTxRef] = useState('');
  const [creatingMember, setCreatingMember] = useState(false);

  // Zoom Capture Modal
  const [captureZoomed, setCaptureZoomed] = useState(false);

  // Section A : Photo Prioritaire (settings/app)
  const [priorityPhotoInput, setPriorityPhotoInput] = useState('');
  const [priorityTitleInput, setPriorityTitleInput] = useState('');
  const [priorityLinkInput, setPriorityLinkInput] = useState('');
  const [savingPriorityPhoto, setSavingPriorityPhoto] = useState(false);

  // Section B : Panneaux Publicitaires (collection "banners")
  const [bannersList, setBannersList] = useState<BannerDocItem[]>([]);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitleInput, setBannerTitleInput] = useState('');
  const [bannerPhotoInput, setBannerPhotoInput] = useState('');
  const [bannerWhatsappInput, setBannerWhatsappInput] = useState('');
  const [bannerDescInput, setBannerDescInput] = useState('');
  const [savingBanner, setSavingBanner] = useState(false);

  // Section C : Partenaires (collection "partners")
  const [partnersFirestoreList, setPartnersFirestoreList] = useState<PartnerItem[]>([]);
  const [secCPartnerName, setSecCPartnerName] = useState('');
  const [secCPartnerLogo, setSecCPartnerLogo] = useState('');
  const [secCPartnerWhatsapp, setSecCPartnerWhatsapp] = useState('');
  const [savingSecCPartner, setSavingSecCPartner] = useState(false);
  const [credCurrentPass, setCredCurrentPass] = useState('');
  const [credNewWhatsapp, setCredNewWhatsapp] = useState('');
  const [credNewPass, setCredNewPass] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);

  // Sauvegarde & Import/Export Données
  const importBackupInputRef = useRef<HTMLInputElement | null>(null);
  const [exportingBackup, setExportingBackup] = useState(false);
  const [importingBackup, setImportingBackup] = useState(false);
  const [pendingBackupImport, setPendingBackupImport] = useState<{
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
  } | null>(null);

  const [actionError, setActionError] = useState<string | null>(null);
  const [syncingFirestore, setSyncingFirestore] = useState(false);
  const [verifyingClient, setVerifyingClient] = useState(false);
  const [clientVerifyReport, setClientVerifyReport] = useState<ClientVerificationSnapshot | null>(null);
  const [firestoreSosAlerts, setFirestoreSosAlerts] = useState<Awaited<ReturnType<typeof fetchAdminSosAlertsOnline>>>([]);
  const [firestoreCandidats, setFirestoreCandidats] = useState<Awaited<ReturnType<typeof fetchAdminCandidatsOnline>>>([]);
  const [firestoreDemandes, setFirestoreDemandes] = useState<FirestoreDemandeRecord[]>([]);
  const [loadingFirestoreAdmin, setLoadingFirestoreAdmin] = useState(false);

  const notifySuccess = (msg: string) => {
    setActionError(null);
    setActionNotice(msg);
  };

  const toCleanFrenchError = (err: unknown, fallback: string): string => {
    let raw = err instanceof Error ? err.message : String(err || '');
    if (/^\s*\{/.test(raw)) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (parsed?.error) raw = parsed.error;
      } catch {}
    }
    raw = raw.replace(/^\[[^\]]+\]\s*/g, '').replace(/^(Erreur Firebase\s*:\s*)+/i, '').trim();
    if (
      !raw ||
      /^\s*\{/.test(raw) ||
      /missing or insufficient permissions|insufficient permissions|permission-denied|auth\/no-current-user|authInfo|operationType/i.test(raw)
    ) {
      return 'Session Firebase à rafraîchir ou connexion instable. Vos droits Boss serveur restent actifs — réessayez.';
    }
    return raw || fallback;
  };

  const notifyError = (err: unknown, fallback = 'Action interrompue — vérifiez votre connexion ou rafraîchissez votre session Boss.') => {
    setActionNotice(null);
    setActionError(toCleanFrenchError(err, fallback));
  };

  const loadFirestoreAdminData = async (forceAuth = false) => {
    await waitForFirebaseAuthReady();
    if (!forceAuth && !isFirebaseAdminSignedIn()) return;
    if (forceAuth) setLoadingFirestoreAdmin(true);
    try {
      const [sosList, candList, demList, fsUsers, fsProviders, fsAbos, fsSmsList, fsRecList, runtimeCfg] = await Promise.all([
        fetchAdminSosAlertsOnline(),
        fetchAdminCandidatsOnline(),
        fetchAdminDemandesOnline().catch(() => [] as FirestoreDemandeRecord[]),
        fetchOnlineUtilisateursForAdmin().catch(() => [] as UserAccount[]),
        fetchOnlineProviders(true).catch(() => [] as ExpertProfile[]),
        fetchAbonnementsOnline().catch(() => [] as SubscriptionPayment[]),
        fetchPaiementsRecusOnline().catch(() => [] as PaiementRecu[]),
        fetchReclamationsOnline().catch(() => [] as ReclamationRecord[]),
        fetchRuntimeConfigOnline().catch(() => null),
      ]);
      if (
        !runtimeCfg ||
        runtimeCfg.version_site !== APP_SITE_VERSION ||
        runtimeCfg.temps_veille_secondes !== DEFAULT_VEILLE_SECONDS
      ) {
        void saveRuntimeConfigOnline(
          { version_site: APP_SITE_VERSION, temps_veille_secondes: DEFAULT_VEILLE_SECONDS },
          { requireGoogleAuth: false }
        ).catch(() => {});
      }
      setFirestoreSosAlerts(sosList);
      setFirestoreCandidats(candList);
      setFirestoreDemandes(demList);
      if (fsAbos.length > 0) {
        setFirestoreAbonnements(fsAbos);
      }
      if (fsSmsList.length > 0) {
        setFirestorePaiementsRecus(fsSmsList);
      }
      if (fsRecList.length > 0) {
        setFirestoreReclamations(fsRecList);
      }
      if (fsUsers.length > 0 || fsProviders.length > 0) {
        const syncRes = await api.adminSyncFirestoreMembers(fsUsers, fsProviders).catch(() => null);
        setData((prev) => {
          if (!prev) return prev;
          const prevCodeById = new Map<string, string>();
          for (const pu of prev.users) {
            if (pu.adminVisibleCode && /^\d{4}$/.test(pu.adminVisibleCode)) {
              prevCodeById.set(pu.id, pu.adminVisibleCode);
            }
          }
          const fsById = new Map<string, UserAccount>();
          const fsByEmail = new Map<string, UserAccount>();
          const fsByPhone = new Map<string, UserAccount>();
          const fsByMatricule = new Map<string, UserAccount>();
          for (const fu of fsUsers) {
            fsById.set(fu.id, fu);
            const fe = (fu.email || '').trim().toLowerCase();
            const fp = (fu.phone || '').replace(/\D/g, '');
            const fm = (fu.matricule || '').replace(/\s+/g, '').toUpperCase();
            if (fe) fsByEmail.set(fe, fu);
            if (fp.length >= 8) fsByPhone.set(fp.slice(-9), fu);
            if (fm) fsByMatricule.set(fm, fu);
          }

          const rawBaseUsers = syncRes?.users ? [...syncRes.users] : [...prev.users];
          const baseUsers = rawBaseUsers.map((u) => {
            const recentCode = recentlyResetCodesRef.current[u.id];
            if (recentCode) {
              return { ...u, adminVisibleCode: recentCode };
            }
            if (u.adminVisibleCode && /^\d{4}$/.test(u.adminVisibleCode)) {
              return u;
            }
            const um = (u.matricule || '').replace(/\s+/g, '').toUpperCase();
            const ue = (u.email || '').trim().toLowerCase();
            const up = (u.phone || '').replace(/\D/g, '');
            const matchedFs =
              fsById.get(u.id) ||
              (um ? fsByMatricule.get(um) : undefined) ||
              (ue ? fsByEmail.get(ue) : undefined) ||
              (up.length >= 8 ? fsByPhone.get(up.slice(-9)) : undefined);
            const preserved = matchedFs?.adminVisibleCode || prevCodeById.get(u.id);
            return preserved ? { ...u, adminVisibleCode: preserved } : u;
          });

          const seenPhones = new Set(baseUsers.map((u) => (u.phone || '').replace(/\D/g, '')).filter((p) => p.length >= 8));
          const seenEmails = new Set(baseUsers.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean));
          const seenIds = new Set(baseUsers.map((u) => u.id));
          for (const fu of fsUsers) {
            const fp = (fu.phone || '').replace(/\D/g, '');
            const fe = (fu.email || '').trim().toLowerCase();
            if (seenIds.has(fu.id)) continue;
            if (fp.length >= 8 && seenPhones.has(fp)) continue;
            if (fe && seenEmails.has(fe)) continue;
            const recentCode = recentlyResetCodesRef.current[fu.id];
            baseUsers.unshift(recentCode ? { ...fu, adminVisibleCode: recentCode } : fu);
            seenIds.add(fu.id);
            if (fp.length >= 8) seenPhones.add(fp);
            if (fe) seenEmails.add(fe);
          }

          const baseProviders = syncRes?.providers ? [...syncRes.providers] : [...prev.providers];
          const seenProvIds = new Set(baseProviders.map((p) => p.id));
          for (const fp of fsProviders) {
            if (!seenProvIds.has(fp.id)) {
              baseProviders.unshift(fp);
              seenProvIds.add(fp.id);
            }
          }

          const computedClients = baseUsers.filter((u) => u.role === 'CLIENT').length;
          const nextStats = syncRes?.stats
            ? { ...syncRes.stats, totalClients: Math.max(syncRes.stats.totalClients, computedClients) }
            : { ...prev.stats, totalClients: Math.max(prev.stats.totalClients, computedClients) };

          return {
            ...prev,
            users: baseUsers,
            providers: baseProviders,
            stats: nextStats,
          };
        });
      }
      if (forceAuth) {
        notifySuccess(
          `Données Firebase chargées (${fsUsers.length} membres, ${fsProviders.length} experts, ${sosList.length} SOS, ${candList.length} candidats) - ${formatHeureCongo()}`
        );
      }
    } catch (err) {
      if (forceAuth) {
        notifyError(err, 'Erreur chargement des données.');
      }
    } finally {
      if (forceAuth) setLoadingFirestoreAdmin(false);
    }
  };

  const loadOverview = (silent = false) => {
    if (!silent) setLoading(true);
    Promise.all([
      api.getAdminOverview(),
      silent ? Promise.resolve(null) : api.getNayoDailyReport(lang).catch(() => null),
      fetchVisitorStats().catch(() => null),
      Promise.all([
        fetchBroadcastsOnline().catch(() => [] as BroadcastMessageRecord[]),
        api.getPublicBroadcasts().then((r) => r.broadcasts).catch(() => [] as BroadcastMessageRecord[]),
      ]),
      silent ? Promise.resolve(null) : fetchAppSettingsDocOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchBannersOnline(true).catch(() => null),
      silent ? Promise.resolve(null) : fetchOnlinePartners(true).catch(() => null),
      silent ? Promise.resolve(null) : fetchPricingRatesOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchPaymentNumbersOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchPubZonePricingOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchGlobalMessageOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchCountryRestrictionsOnline().catch(() => null),
      silent ? Promise.resolve(null) : api.adminGetCountryRestrictions().catch(() => null),
    ])
      .then(([res, repRes, vStats, [fsBroadcasts, srvBroadcasts], appCfg, fsBanners, fsPartners, fsPricingRates, fsPayNumbers, fsPubZonePricing, fsGlobalMsg, fsCountryStatuses, srvCountryRestrictions]) => {
        setServerVerifiedAdmin(true);
        setErrorMsg(null);
        if (Array.isArray(res?.deletedBillboardAdIds)) {
          syncServerDeletedAdIds(res.deletedBillboardAdIds);
        }
        setData((prev) => {
          const prevCodeMap = new Map<string, string>();
          if (prev?.users) {
            for (const pu of prev.users) {
              if (pu.adminVisibleCode && /^\d{4}$/.test(pu.adminVisibleCode)) {
                prevCodeMap.set(pu.id, pu.adminVisibleCode);
              }
            }
          }
          return {
            ...res,
            users: res.users.map((u) => {
              const forcedCode = recentlyResetCodesRef.current[u.id] || (!u.adminVisibleCode ? prevCodeMap.get(u.id) : undefined);
              return forcedCode ? { ...u, adminVisibleCode: forcedCode } : u;
            }),
          };
        });
        if (vStats) setVisitorStats(vStats);
        if (fsBanners) setBannersList(fsBanners);
        if (fsPartners) setPartnersFirestoreList(fsPartners);
        if (fsCountryStatuses || srvCountryRestrictions?.countryStatuses) {
          setCountryStatuses((prev) => ({
            ...prev,
            ...(fsCountryStatuses || {}),
            ...(srvCountryRestrictions?.countryStatuses || {}),
          }));
        }
        if (fsPubZonePricing || res.adZonePricing) {
          setAdZonePricing(fsPubZonePricing || res.adZonePricing || DEFAULT_PUB_ZONE_PRICING);
        }
        const mergedBroadcastMap = new Map<string, BroadcastMessageRecord>();
        for (const bc of [...srvBroadcasts, ...fsBroadcasts]) {
          if (bc && bc.message) mergedBroadcastMap.set(bc.id, bc);
        }
        setBroadcastsList(
          Array.from(mergedBroadcastMap.values()).sort(
            (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
          )
        );
        setLastSeenCounts((prev) =>
          prev ?? {
            users: res.users.length,
            drafts: res.registrationDrafts?.length || 0,
            problems: res.problemRequests?.length || 0,
          }
        );
        if (repRes?.report) setDailyReport(repRes.report);
        if (!silent && res.siteSettings) {
          setSettingsForm(res.siteSettings);
          const resolvedSub = resolveSubscriptionConfig(res.subscriptionConfig, appCfg);
          const hydratedMatrix = sanitizeCategoryPricing(
            fsPricingRates?.categoryPricing ?? res.subscriptionConfig?.categoryPricing,
            {
              EXPERT: resolvedSub.priceExpertCdf,
              VENDEUR: resolvedSub.priceVendeurCdf,
              FOURNISSEUR: resolvedSub.priceFournisseurCdf,
              ENTREPRISE: resolvedSub.priceEntrepriseCdf,
            }
          );
          setCategoryPricingState(hydratedMatrix);
          const hydratedNumbers =
            fsPayNumbers && fsPayNumbers.length > 0
              ? sanitizePaymentNumbers(fsPayNumbers)
              : res.paymentNumbers && res.paymentNumbers.length > 0
                ? sanitizePaymentNumbers(res.paymentNumbers)
                : resolvePaymentNumbers(resolvedSub, appCfg);
          setPaymentNumbersList(hydratedNumbers);
          setPriceExpertInput(String(hydratedMatrix.EXPERT.C));
          setPriceVendeurInput(String(hydratedMatrix.VENDEUR.C));
          setPriceFournisseurInput(String(hydratedMatrix.FOURNISSEUR.C));
          setPriceEntrepriseInput(String(hydratedMatrix.ENTREPRISE.C));
          setMpesaNumberInput(resolvedSub.mpesaNumber || '+243 82 13 38 794');
          setMpesaNameInput(resolvedSub.mpesaName || 'GADI EZRA');
          if (fsGlobalMsg) {
            setGlobalMsgTitleInput(fsGlobalMsg.title);
            setGlobalMsgSubtitleInput(fsGlobalMsg.subtitle);
            setGlobalMsgEnabledInput(fsGlobalMsg.enabled);
          } else if (typeof fsPricingRates?.freeUntilJanuary === 'boolean') {
            setGlobalMsgEnabledInput(fsPricingRates.freeUntilJanuary);
          }
          if (appCfg || fsPricingRates) {
            if (appCfg) {
              setMaxPriceFilterInput(String(appCfg.maxPriceFilter));
              setPriorityPhotoInput(appCfg.priorityPhotoUrl || '');
              setPriorityTitleInput(appCfg.priorityTitle || '');
              setPriorityLinkInput(appCfg.priorityLink || '');
              if (appCfg.defaultLanguage) setDefaultLanguageInput(appCfg.defaultLanguage);
              if (appCfg.enabledLanguages && appCfg.enabledLanguages.length > 0) {
                setEnabledLanguagesInput(appCfg.enabledLanguages);
              }
            }
            setUsdRateInput(String(fsPricingRates?.usdToCdf ?? appCfg?.tauxUSD ?? res.exchangeRates.usdToCdf));
            setEurRateInput(String(fsPricingRates?.eurToCdf ?? appCfg?.tauxEUR ?? res.exchangeRates.eurToCdf));
          } else {
            setUsdRateInput(String(res.exchangeRates.usdToCdf));
            setEurRateInput(String(res.exchangeRates.eurToCdf));
          }
        }
        if (res.adminPhone && !credNewWhatsapp) {
          setCredNewWhatsapp(res.adminPhone);
        }
        if (convModalIdRef.current) {
          setConversationModal(res.conversations.find((c) => c.id === convModalIdRef.current) || null);
        }
        if (!silent && dossierUserIdRef.current) {
          void api
            .adminGetMemberDossier(dossierUserIdRef.current)
            .then(setDossierModal)
            .catch(() => {});
        }
        void loadFirestoreAdminData(false);
      })
      .catch((err) => {
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) {
          if (silent) {
            api
              .getMe()
              .then((meRes) => {
                if (meRes?.user?.role !== 'ADMIN') {
                  setServerVerifiedAdmin(false);
                  setData(null);
                  onLogout();
                }
              })
              .catch((meErr) => {
                const meStatus = (meErr as { status?: number })?.status;
                if (meStatus === 401 || meStatus === 403) {
                  setServerVerifiedAdmin(false);
                  setData(null);
                  onLogout();
                }
              });
            return;
          }
          setServerVerifiedAdmin(false);
          setData(null);
          onLogout();
          return;
        }
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Erreur chargement Administrateur.');
        }
      })
      .finally(() => {
        if (!silent) setLoading(false);
      });
  };

  useEffect(() => {
    convModalIdRef.current = conversationModal?.id || null;
  }, [conversationModal?.id]);

  useEffect(() => {
    dossierUserIdRef.current = dossierModal?.user.id || null;
  }, [dossierModal?.user.id]);

  useEffect(() => {
    let active = true;
    const unsubs: Array<() => void> = [];
    loadOverview(false);
    const pollTimer = window.setInterval(() => {
      loadOverview(true);
    }, 12000);

    const unsubAdsDirect = subscribeOnlineBillboardAds((ads) => {
      if (!active) return;
      setFirestoreAdsSynced(true);
      setFirestoreBillboardAds(Array.isArray(ads) ? ads : []);
    }, undefined, 500, isFirebaseAdminSignedIn());
    unsubs.push(unsubAdsDirect);

    const attachFirestoreListeners = () => {
      if (!active || unsubs.length > 1) return;
      unsubs.push(
        subscribeAbonnementsOnline((abos) => {
          setFirestoreAbonnements(Array.isArray(abos) ? abos : []);
        }),
        subscribeBlockedAttemptsOnline((attempts) => {
          setFirestoreBlockedAttempts(Array.isArray(attempts) ? attempts : []);
        }),
        subscribePaiementsRecusOnline((items) => {
          setFirestorePaiementsRecus(Array.isArray(items) ? items : []);
        }),
        subscribeReclamationsOnline((items) => {
          setFirestoreReclamations(Array.isArray(items) ? items : []);
        }),
        subscribeCountryRestrictionsOnline((statuses) => {
          if (statuses && typeof statuses === 'object') {
            setCountryStatuses((prev) => ({ ...prev, ...statuses }));
          }
        })
      );
    };

    void testConnection().then((ok) => {
      if (ok && active) {
        attachFirestoreListeners();
      }
    });

    const unsubAuth = subscribeFirebaseAdminAuth((_user, isAdmin) => {
      setFirebaseAdminConnected(isAdmin);
      if (isAdmin) {
        void fetchOnlineBillboardAds(true)
          .then((ads) => {
            if (active && Array.isArray(ads)) {
              setFirestoreAdsSynced(true);
              setFirestoreBillboardAds(ads);
            }
          })
          .catch(() => {});
        void testConnection({ forceRefresh: true }).then((ok) => {
          if (ok && active) attachFirestoreListeners();
        });
        void loadFirestoreAdminData(false);
      }
    });
    return () => {
      active = false;
      window.clearInterval(pollTimer);
      unsubs.forEach((fn) => fn());
      unsubAuth();
    };
  }, [firebaseAdminConnected]);

  useEffect(() => {
    if (!reportQuestionCustomRef.current) {
      setReportQuestion(getDefaultNayoReportQuestion(lang));
    }
    void api
      .getNayoDailyReport(lang)
      .then((repRes) => {
        if (repRes?.report) setDailyReport(repRes.report);
      })
      .catch(() => {});
  }, [lang]);

  useEffect(() => {
    if (menu !== 'posters') return;
    const canvas = posterCanvasRef.current;
    if (!canvas) return;
    let active = true;
    void renderMarketingPosterCanvas(canvas, {
      template: posterTemplate,
      format: posterFormat,
      title: posterTitle,
      subtitle: posterSubtitle,
      priceLabel: posterPriceLabel,
      whatsapp: posterWhatsapp,
      matricule: posterMatricule,
      photoDataUrl: posterPhotoDataUrl,
      siteLogoDataUrl: settingsForm.logoDataUrl,
      siteName: settingsForm.siteName || 'NAYOPRO',
    }).then((dataUrl) => {
      if (active && dataUrl) setPosterPreviewUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [
    menu,
    posterTemplate,
    posterFormat,
    posterTitle,
    posterSubtitle,
    posterPriceLabel,
    posterWhatsapp,
    posterMatricule,
    posterPhotoDataUrl,
    settingsForm.logoDataUrl,
    settingsForm.siteName,
  ]);

  useEffect(() => {
    selectedPhotoPreviewRef.current = selectedPhotoPreviewUrl;
  }, [selectedPhotoPreviewUrl]);

  useEffect(() => {
    selectedPhotosRef.current = selectedPhotos;
  }, [selectedPhotos]);

  useEffect(() => {
    editPhotoPreviewRef.current = editingAd?.newPhotoPreviewUrl || '';
  }, [editingAd?.newPhotoPreviewUrl]);

  useEffect(() => {
    editNewPhotosRef.current = editingAd?.newPhotoItems || [];
  }, [editingAd?.newPhotoItems]);

  useEffect(() => {
    recordedVoicePreviewRef.current = recordedVoicePreviewUrl;
  }, [recordedVoicePreviewUrl]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
      }
      if (voiceMediaRecorderRef.current && voiceMediaRecorderRef.current.state !== 'inactive') {
        try {
          voiceMediaRecorderRef.current.stop();
        } catch {}
      }
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
      }
      if (voicePreviewAudioRef.current) {
        try {
          voicePreviewAudioRef.current.pause();
        } catch {}
      }
      if (presetAudioTestRef.current) {
        try {
          presetAudioTestRef.current.pause();
        } catch {}
      }
      stopActiveAdAudio();
      if (selectedPhotoPreviewRef.current) {
        try {
          URL.revokeObjectURL(selectedPhotoPreviewRef.current);
        } catch {}
      }
      selectedPhotosRef.current.forEach((p) => {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {}
      });
      if (editPhotoPreviewRef.current) {
        try {
          URL.revokeObjectURL(editPhotoPreviewRef.current);
        } catch {}
      }
      editNewPhotosRef.current.forEach((p) => {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {}
      });
      if (recordedVoicePreviewRef.current) {
        try {
          URL.revokeObjectURL(recordedVoicePreviewRef.current);
        } catch {}
      }
    };
  }, []);

  const readFileAsDataUrl = (file: File | null, maxBytes: number, cb: (url: string) => void) => {
    if (!file) return;
    if (file.size > maxBytes) {
      setActionNotice(`Fichier trop volumineux (max ${Math.round((maxBytes / 1_000_000) * 10) / 10} Mo).`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') cb(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const probeVideoDuration = (file: File): Promise<number> =>
    new Promise((resolve) => {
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

  const handleCancelAdUpload = () => {
    if (adUploadAbortRef.current) {
      adUploadAbortRef.current.abort();
      adUploadAbortRef.current = null;
    }
    setAdUploading(false);
    setAdUploadProgress(null);
    setAdUploadLabel(null);
    setAdVideoError(null);
    setAdUploadSuccessMsg(null);
  };

  const handleConnectGoogleAdminForUpload = async () => {
    setAdVideoError(null);
    setAdFormError(null);
    try {
      await ensureFreshFirebaseAdminToken({ interactive: true, preferPopupImmediately: true });
      setFirebaseAdminConnected(true);
      const report = await inspectAdminAuthStatus();
      setAdminStatusReport(report);
    } catch (err) {
      setAdFormError(
        err instanceof Error
          ? err.message
          : 'Connexion Google annulée ou momentanément indisponible.'
      );
    }
  };

  const handleCheckAdminStatus = async () => {
    setCheckingAdminStatus(true);
    setAdFormError(null);
    try {
      const report = await inspectAdminAuthStatus();
      setAdminStatusReport(report);
      setFirebaseAdminConnected(report.isFounder && report.tokenFresh);
    } catch (err) {
      setAdFormError(
        err instanceof Error ? err.message : 'Vérification du statut Admin impossible.'
      );
    } finally {
      setCheckingAdminStatus(false);
    }
  };

  const handleResetAdminCacheAndReconnect = async () => {
    setResettingAdminCache(true);
    setAdFormError(null);
    setAdVideoError(null);
    try {
      const report = await resetAdminCacheAndReconnect();
      setAdminStatusReport(report);
      setFirebaseAdminConnected(report.isFounder && report.tokenFresh);
      notifySuccess(`Cache vidé et session Admin rafraîchie (${report.email || ADMIN_FOUNDER_EMAIL}).`);
    } catch (err) {
      setAdFormError(
        err instanceof Error ? err.message : 'Impossible de vider le cache et reconnecter Admin.'
      );
    } finally {
      setResettingAdminCache(false);
    }
  };

  const clearSelectedPhoto = () => {
    if (selectedPhotoPreviewUrl) {
      try {
        URL.revokeObjectURL(selectedPhotoPreviewUrl);
      } catch {}
    }
    setSelectedPhotoFile(null);
    setSelectedPhotoPreviewUrl('');
    selectedPhotos.forEach((p) => {
      try {
        URL.revokeObjectURL(p.previewUrl);
      } catch {}
    });
    setSelectedPhotos([]);
  };

  const removeSingleSelectedPhoto = (photoId: string) => {
    setSelectedPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target?.previewUrl) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {}
      }
      return prev.filter((p) => p.id !== photoId);
    });
  };

  const handleSelectMultiplePhotos = async (fileList: FileList | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    setAdUploadSuccessMsg(null);
    if (!fileList || fileList.length === 0) return;

    const currentCount = selectedPhotos.length;
    const remainingSlots = Math.max(0, MAX_BILLBOARD_PHOTOS - currentCount);
    if (remainingSlots <= 0) {
      setAdVideoError(`Maximum ${MAX_BILLBOARD_PHOTOS} photos par publicité.`);
      return;
    }

    const picked = Array.from(fileList).slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      setAdVideoError(`Maximum ${MAX_BILLBOARD_PHOTOS} photos autorisées (${fileList.length - remainingSlots} ignorée(s)).`);
    }

    const added: Array<{ id: string; file: File; previewUrl: string }> = [];
    for (let i = 0; i < picked.length; i += 1) {
      const file = picked[i];
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setAdVideoError(check.error);
        continue;
      }
      let compressed = file;
      try {
        compressed = await compressPhotoForBillboard(file);
      } catch {
        compressed = file;
      }
      let previewUrl = '';
      try {
        previewUrl = URL.createObjectURL(compressed);
      } catch {
        previewUrl = '';
      }
      added.push({
        id: `ph-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        file: compressed,
        previewUrl,
      });
    }
    if (added.length > 0) {
      setSelectedPhotos((prev) => [...prev, ...added].slice(0, MAX_BILLBOARD_PHOTOS));
    }
  };

  const stopVoicePreviewPlayback = () => {
    if (voicePreviewAudioRef.current) {
      try {
        voicePreviewAudioRef.current.pause();
        voicePreviewAudioRef.current.currentTime = 0;
      } catch {}
      voicePreviewAudioRef.current = null;
    }
    if (presetAudioTestRef.current) {
      try {
        presetAudioTestRef.current.pause();
        presetAudioTestRef.current.currentTime = 0;
      } catch {}
      presetAudioTestRef.current = null;
    }
    setIsPlayingVoicePreview(false);
  };

  const resetVoiceRecordingState = () => {
    stopVoicePreviewPlayback();
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceMediaRecorderRef.current && voiceMediaRecorderRef.current.state !== 'inactive') {
      try {
        voiceMediaRecorderRef.current.stop();
      } catch {}
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      voiceStreamRef.current = null;
    }
    if (recordedVoicePreviewUrl) {
      try {
        URL.revokeObjectURL(recordedVoicePreviewUrl);
      } catch {}
    }
    setIsRecordingVoice(false);
    setVoiceRecordingSeconds(0);
    setRecordedVoicePreviewUrl('');
    setRecordedVoiceFile(null);
    setRecordedVoiceDurationSec(0);
    setRecordedVoiceKept(false);
    setVoiceMicError(null);
    setVoiceRecorderTarget(null);
  };

  const stopVoiceRecording = () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceMediaRecorderRef.current && voiceMediaRecorderRef.current.state !== 'inactive') {
      try {
        voiceMediaRecorderRef.current.stop();
      } catch {}
    }
    setIsRecordingVoice(false);
  };

  const startVoiceRecording = async (target: 'create' | 'edit') => {
    stopVoicePreviewPlayback();
    setVoiceMicError(null);
    setAdAudioError(null);
    if (recordedVoicePreviewUrl) {
      try {
        URL.revokeObjectURL(recordedVoicePreviewUrl);
      } catch {}
      setRecordedVoicePreviewUrl('');
    }
    setRecordedVoiceFile(null);
    setRecordedVoiceKept(false);
    setRecordedVoiceDurationSec(0);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceMicError('Micro non autorisé, tu peux choisir une musique MP3 à la place');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      const mimeCandidate = MediaRecorder.isTypeSupported?.('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported?.('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported?.('audio/mp4')
            ? 'audio/mp4'
            : '';
      const recorder = mimeCandidate ? new MediaRecorder(stream, { mimeType: mimeCandidate }) : new MediaRecorder(stream);
      voiceMediaRecorderRef.current = recorder;
      voiceDurationTickRef.current = 0;
      setVoiceRecorderTarget(target);
      setVoiceRecordingSeconds(0);
      setIsRecordingVoice(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (voiceTimerRef.current) {
          window.clearInterval(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
        if (voiceStreamRef.current) {
          voiceStreamRef.current.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {}
          });
          voiceStreamRef.current = null;
        }
        setIsRecordingVoice(false);
        const recType = recorder.mimeType || mimeCandidate || 'audio/webm';
        const ext = recType.includes('mp4') ? 'm4a' : recType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(voiceChunksRef.current, { type: recType });
        if (blob.size <= 0) {
          setVoiceMicError("Enregistrement vide, essaie encore ou choisis une musique MP3.");
          return;
        }
        const dur = Math.max(1, Math.min(MAX_AUDIO_DURATION_SECONDS, voiceDurationTickRef.current || 1));
        const file = new File([blob], `voix_boss_${Date.now()}.${ext}`, { type: recType.split(';')[0] });
        let previewUrl = '';
        try {
          previewUrl = URL.createObjectURL(blob);
        } catch {}
        setRecordedVoicePreviewUrl(previewUrl);
        setRecordedVoiceFile(file);
        setRecordedVoiceDurationSec(dur);
      };

      recorder.start(250);
      voiceTimerRef.current = window.setInterval(() => {
        voiceDurationTickRef.current += 1;
        const sec = voiceDurationTickRef.current;
        setVoiceRecordingSeconds(sec);
        if (sec >= MAX_AUDIO_DURATION_SECONDS) {
          stopVoiceRecording();
        }
      }, 1000);
    } catch {
      setIsRecordingVoice(false);
      setVoiceMicError('Micro non autorisé, tu peux choisir une musique MP3 à la place');
    }
  };

  const togglePlayRecordedVoice = () => {
    if (!recordedVoicePreviewUrl) return;
    if (isPlayingVoicePreview && voicePreviewAudioRef.current) {
      stopVoicePreviewPlayback();
      return;
    }
    stopVoicePreviewPlayback();
    try {
      const audio = new Audio(recordedVoicePreviewUrl);
      audio.loop = false;
      audio.onended = () => setIsPlayingVoicePreview(false);
      audio.onerror = () => setIsPlayingVoicePreview(false);
      voicePreviewAudioRef.current = audio;
      notifyAudioWillPlay(audio);
      setIsPlayingVoicePreview(true);
      void audio.play().catch(() => setIsPlayingVoicePreview(false));
    } catch {
      setIsPlayingVoicePreview(false);
    }
  };

  const playPresetSample = (preset: AdPresetSoundName) => {
    if (preset === 'Aucun') return;
    stopVoicePreviewPlayback();
    try {
      const file = generatePresetSoundFile(preset);
      const url = URL.createObjectURL(file);
      const audio = new Audio(url);
      audio.loop = false;
      const cleanup = () => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      presetAudioTestRef.current = audio;
      notifyAudioWillPlay(audio);
      void audio.play().catch(cleanup);
    } catch {}
  };

  const handleSelectAudioMp3 = async (file: File | null, target: 'create' | 'edit') => {
    setAdAudioError(null);
    setVoiceMicError(null);
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) {
      setAdAudioError(`Trop lourd (${(file.size / (1024 * 1024)).toFixed(1)} Mo · max 10 Mo).`);
      if (target === 'create') {
        setSelectedAudioFile(null);
        setSelectedAudioDurationSec(0);
      } else {
        setEditingAd((prev) => (prev ? { ...prev, editAudioFile: null, editAudioDurationSec: 0 } : prev));
      }
      return;
    }
    const baseCheck = validateAudioFile(file);
    if (!baseCheck.ok) {
      setAdAudioError(baseCheck.error);
      if (target === 'create') {
        setSelectedAudioFile(null);
        setSelectedAudioDurationSec(0);
      } else {
        setEditingAd((prev) => (prev ? { ...prev, editAudioFile: null, editAudioDurationSec: 0 } : prev));
      }
      return;
    }
    const dur = await probeAudioDuration(file).catch(() => 15);
    if (dur > MAX_AUDIO_DURATION_SECONDS) {
      setAdAudioError(`Trop long (${dur} sec · max ${MAX_AUDIO_DURATION_SECONDS} sec).`);
      if (target === 'create') {
        setSelectedAudioFile(null);
        setSelectedAudioDurationSec(0);
      } else {
        setEditingAd((prev) => (prev ? { ...prev, editAudioFile: null, editAudioDurationSec: 0 } : prev));
      }
      return;
    }
    if (target === 'create') {
      setAdSoundChoice('musique');
      setSelectedAudioFile(file);
      setSelectedAudioDurationSec(dur);
    } else {
      setEditingAd((prev) =>
        prev
          ? {
              ...prev,
              editSoundChoice: 'musique',
              editAudioFile: file,
              editAudioDurationSec: dur,
            }
          : prev
      );
    }
  };

  const closeEditingAd = () => {
    stopVoiceRecording();
    resetVoiceRecordingState();
    if (editingAd?.newPhotoPreviewUrl) {
      try {
        URL.revokeObjectURL(editingAd.newPhotoPreviewUrl);
      } catch {}
    }
    editingAd?.newPhotoItems.forEach((p) => {
      try {
        URL.revokeObjectURL(p.previewUrl);
      } catch {}
    });
    setEditingAd(null);
  };

  const handleSelectSinglePhoto = async (file: File | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    setAdUploadSuccessMsg(null);
    if (!file) return;
    const check = validatePhotoFile(file);
    if (!check.ok) {
      setAdVideoError(check.error);
      return;
    }
    let compressed = file;
    try {
      compressed = await compressPhotoForBillboard(file);
    } catch {
      compressed = file;
    }
    if (selectedPhotoPreviewUrl) {
      try {
        URL.revokeObjectURL(selectedPhotoPreviewUrl);
      } catch {}
    }
    try {
      const previewUrl = URL.createObjectURL(compressed);
      setSelectedPhotoPreviewUrl(previewUrl);
    } catch {
      setSelectedPhotoPreviewUrl('');
    }
    setSelectedPhotoFile(compressed);
  };

  const handleSelectSingleVideo = async (file: File | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    setAdUploadSuccessMsg(null);
    if (!file) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setSelectedVideoFile(null);
      setAdVideoError('Fichier trop lourd (max 500 Mo).');
      return;
    }
    const check = validateVideoFile(file);
    if (!check.ok) {
      setSelectedVideoFile(null);
      setAdVideoError(check.error);
      return;
    }
    let dur = 15;
    try {
      dur = await probeVideoDuration(file);
    } catch {
      dur = 15;
    }
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      setSelectedVideoFile(null);
      setAdVideoError(`Vidéo trop longue (${dur}s, max 5 min).`);
      return;
    }
    setSelectedVideoDurationSec(Math.max(1, dur));
    setSelectedVideoFile(file);
  };

  const handleEditAddPhotos = async (fileList: FileList | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    if (!fileList || fileList.length === 0 || !editingAd) return;
    const currentTotal = editingAd.keptImageUrls.length + editingAd.newPhotoItems.length;
    const remainingSlots = Math.max(0, MAX_BILLBOARD_PHOTOS - currentTotal);
    if (remainingSlots <= 0) {
      setAdVideoError(`Maximum ${MAX_BILLBOARD_PHOTOS} photos par publicité.`);
      return;
    }
    const picked = Array.from(fileList).slice(0, remainingSlots);
    const added: Array<{ id: string; file: File; previewUrl: string }> = [];
    for (let i = 0; i < picked.length; i += 1) {
      const file = picked[i];
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setAdVideoError(check.error);
        continue;
      }
      let compressed = file;
      try {
        compressed = await compressPhotoForBillboard(file);
      } catch {
        compressed = file;
      }
      let nextPreview = '';
      try {
        nextPreview = URL.createObjectURL(compressed);
      } catch {}
      added.push({
        id: `eph-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        file: compressed,
        previewUrl: nextPreview,
      });
    }
    if (added.length > 0) {
      setEditingAd((prev) =>
        prev
          ? {
              ...prev,
              newPhotoItems: [...prev.newPhotoItems, ...added].slice(0, MAX_BILLBOARD_PHOTOS),
            }
          : prev
      );
    }
  };

  const handleEditSelectVideo = async (file: File | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    if (!file || !editingAd) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setEditingAd((prev) => (prev ? { ...prev, newVideoFile: null } : prev));
      setAdVideoError('Fichier trop lourd (max 500 Mo).');
      return;
    }
    const check = validateVideoFile(file);
    if (!check.ok) {
      setEditingAd((prev) => (prev ? { ...prev, newVideoFile: null } : prev));
      setAdVideoError(check.error);
      return;
    }
    let dur = 15;
    try {
      dur = await probeVideoDuration(file);
    } catch {
      dur = 15;
    }
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      setEditingAd((prev) => (prev ? { ...prev, newVideoFile: null } : prev));
      setAdVideoError(`Vidéo trop longue (${dur}s, max 5 min).`);
      return;
    }
    setEditingAd((prev) =>
      prev
        ? {
            ...prev,
            newVideoFile: file,
            newVideoDurationSec: Math.max(1, dur),
            removeVideo: false,
          }
        : prev
    );
  };

  const handleAdMultiMediaSelect = async (
    fileList: FileList | null,
    targetList: AdMediaItem[],
    onUpdate: (next: AdMediaItem[]) => void
  ) => {
    setAdVideoError(null);
    setAdUploadSuccessMsg(null);
    if (!fileList || fileList.length === 0) return;

    // 3. Vérification obligatoire de la connexion Admin AVANT de lancer tout upload
    try {
      await verifyAdminUploadAuth();
      setFirebaseAdminConnected(isFirebaseAdminSignedIn());
    } catch (authErr) {
      setAdVideoError(
        authErr instanceof Error
          ? authErr.message
          : `Erreur Firebase Storage : [AUTH] Connectez l'Admin (${ADMIN_FOUNDER_EMAIL}) avant l'upload.`
      );
      return;
    }

    const abortController = new AbortController();
    adUploadAbortRef.current = abortController;

    let current = [...targetList];
    setAdUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        if (abortController.signal.aborted) break;
        if (current.length >= 10) {
          setAdVideoError('Maximum 10 médias autorisés par campagne publicitaire.');
          break;
        }
        const detected = detectMediaKindAndMime(file);
        if (!detected) {
          setAdVideoError(
            `Format refusé pour « ${file.name} ». Photo : JPG, PNG, WEBP · Vidéo : MP4, MOV, WEBM.`
          );
          continue;
        }

        if (detected.kind === 'PHOTO') {
          const check = validatePhotoFile(file);
          if (!check.ok) {
            setAdVideoError(check.error);
            continue;
          }
          try {
            setAdUploadProgress(0);
            setAdUploadLabel(
              file.size > 10 * 1024 * 1024
                ? `Optimisation & Upload ${file.name}...`
                : `Upload ${file.name}...`
            );
            const downloadUrl = await uploadBillboardMediaToStorage(file, {
              signal: abortController.signal,
              onStatusNotice: (notice) => setAdUploadLabel(notice),
              onProgress: (pct) => {
                setAdUploadProgress(pct);
                setAdUploadLabel(`Upload ${file.name} : ${pct}%`);
              },
              onRetryAttempt: (attempt, maxRetries) => {
                setAdUploadLabel(`Nouvelle tentative ${attempt}/${maxRetries} (${file.name})...`);
              },
            });
            current = [
              ...current,
              {
                id: `med-p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'PHOTO',
                dataUrl: downloadUrl,
                mediaUrl: downloadUrl,
              },
            ];
            onUpdate(current);
            setAdUploadSuccessMsg(MEDIA_ADDED_SUCCESS_MESSAGE);
          } catch (err) {
            if (err instanceof UploadCancelledError || abortController.signal.aborted) {
              break;
            }
            setAdVideoError(
              err instanceof Error
                ? err.message
                : `Erreur Firebase Storage : [ERREUR] Upload photo échoué (${file.name}).`
            );
          }
        } else {
          // VIDÉO : MAX 500 Mo / 5 min
          if (file.size > MAX_VIDEO_BYTES) {
            setAdVideoError('Vidéo trop lourde (max 500 Mo).');
            continue;
          }
          const sizeCheck = validateVideoFile(file);
          if (!sizeCheck.ok) {
            setAdVideoError(sizeCheck.error);
            continue;
          }
          let dur = 15;
          try {
            dur = await probeVideoDuration(file);
          } catch {
            dur = 15;
          }
          if (dur > MAX_VIDEO_DURATION_SECONDS) {
            setAdVideoError(`Vidéo trop longue (${dur}s, max 5 minutes).`);
            continue;
          }
          if (abortController.signal.aborted) break;
          try {
            setAdUploadProgress(0);
            setAdUploadLabel(`Upload vidéo ${file.name} : 0%`);
            const downloadUrl = await uploadBillboardMediaToStorage(file, {
              signal: abortController.signal,
              onStatusNotice: (notice) => setAdUploadLabel(notice),
              onProgress: (pct) => {
                setAdUploadProgress(pct);
                setAdUploadLabel(`Upload vidéo ${file.name} : ${pct}%`);
              },
              onRetryAttempt: (attempt, maxRetries) => {
                setAdUploadLabel(`Reconnexion ${attempt}/${maxRetries} (${file.name})...`);
              },
            });
            current = [
              ...current,
              {
                id: `med-v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'VIDEO',
                dataUrl: downloadUrl,
                mediaUrl: downloadUrl,
                durationSec: Math.max(1, dur),
              },
            ];
            onUpdate(current);
            setAdUploadSuccessMsg(MEDIA_ADDED_SUCCESS_MESSAGE);
          } catch (err) {
            if (err instanceof UploadCancelledError || abortController.signal.aborted) {
              break;
            }
            // Session preserved: never log out, never disconnect
            setAdVideoError(formatRealAdError(err, 'Fichier vidéo trop lourd ou trop longue (max 500 Mo, 5 min max).'));
          }
        }
      }
    } finally {
      if (adUploadAbortRef.current === abortController) {
        adUploadAbortRef.current = null;
      }
      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);
    }
  };

  const moveMediaItem = (list: AdMediaItem[], idx: number, dir: -1 | 1): AdMediaItem[] => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return list;
    const copy = [...list];
    const [picked] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, picked);
    return copy;
  };

  const openMemberDossier = async (userId: string) => {
    setDossierLoading(true);
    try {
      const res = await api.adminGetMemberDossier(userId);
      setDossierModal(res);
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Impossible de charger la fiche complète.', 'Ekoki te kotanga dossier mobimba.', 'Unable to load full dossier.', 'Imeshindwa kupakia faili kamili.'));
    } finally {
      setDossierLoading(false);
    }
  };

  const handleFounderPlanAction = async (
    userId: string,
    duration: FounderDurationKey | '1_WEEK',
    action: 'ACTIVER' | 'PROLONGER' | 'RACCOURCIR' | 'DESACTIVER' = 'ACTIVER',
    startDate?: string
  ) => {
    setActionNotice(null);
    setActionError(null);
    setActivationBusy(true);
    try {
      const res = await api.adminActivateMemberPlan(userId, duration, action, startDate);
      if (res.provider) {
        await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      }
      const lbl = getFounderDurations(lang).find((d) => d.key === duration)?.label || tx(lang, '1 mois', 'Sanza 1', '1 month', 'Mwezi 1');
      notifySuccess(
        action === 'DESACTIVER'
          ? tx(lang, `Compte ${res.user.name} désactivé · Publié sur Firebase pour tout le monde - ${formatHeureCongo()}`, `Compte ${res.user.name} ekangami · Ebimi na Firebase - ${formatHeureCongo()}`, `Account ${res.user.name} deactivated · Published on Firebase - ${formatHeureCongo()}`, `Akaunti ${res.user.name} imezimwa - ${formatHeureCongo()}`)
          : tx(lang, `${action} — ${res.user.name} (${lbl}) · Publié sur Firebase pour tout le monde - ${formatHeureCongo()}`, `${action} — ${res.user.name} (${lbl}) · Ebimi na Firebase - ${formatHeureCongo()}`, `${action} — ${res.user.name} (${lbl}) · Published on Firebase - ${formatHeureCongo()}`, `${action} — ${res.user.name} (${lbl}) - ${formatHeureCongo()}`)
      );
      setActivationTargetUser(null);
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur Firebase / action abonnement.', 'Libunga na Firebase / abonnement.', 'Firebase / subscription error.', 'Hitilafu ya Firebase / usajili.'));
    } finally {
      setActivationBusy(false);
    }
  };

  const handleValidatePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentModalUser) return;
    setPayBusy(true);
    setActionNotice(null);
    try {
      await api.adminValidatePayment(paymentModalUser.id, {
        operator: payOpInput,
        amountCdf: Math.max(1000, Number(payAmountInput) || 25000),
        currency: payCurrencyInput,
        transactionRef: payRefInput.trim() || undefined,
        proofImageName: payProofName || undefined,
        proofDataUrl: payProofDataUrl || undefined,
        paidAt: payDateInput ? new Date(payDateInput).toISOString() : undefined,
      });
      setActionNotice(tx(lang, `Paiement validé et reçu émis pour ${paymentModalUser.name}.`, `Futi endimami mpe reçu ebimi mpo na ${paymentModalUser.name}.`, `Payment validated and receipt issued for ${paymentModalUser.name}.`, `Malipo yamethibitishwa kwa ${paymentModalUser.name}.`));
      setPaymentModalUser(null);
      setPayRefInput('');
      setPayProofName('');
      setPayProofDataUrl('');
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur validation paiement.', 'Libunga na kondima futi.', 'Payment validation error.', 'Hitilafu ya kuthibitisha malipo.'));
    } finally {
      setPayBusy(false);
    }
  };

  const handlePermanentBlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!permBlockTargetUser) return;
    setActionNotice(null);
    try {
      const res = await api.adminPermanentBlockUser(permBlockTargetUser.id, permBlockReason.trim());
      setActionNotice(
        tx(lang, `Blocage DÉFINITIF effectué : ${res.user.name} (${res.user.phone}) ajouté à la liste noire.`, `Kokanga ya LIBELA esalemi : ${res.user.name} (${res.user.phone}) abakisami na liste noire.`, `PERMANENT block applied: ${res.user.name} (${res.user.phone}) blacklisted.`, `Kuzuia KWA KUDUMU: ${res.user.name} (${res.user.phone}).`)
      );
      setPermBlockTargetUser(null);
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur blocage définitif.', 'Libunga na kokanga ya libela.', 'Permanent block error.', 'Hitilafu ya kuzuia kabisa.'));
    }
  };

  const applyResetCodeLocally = (targetId: string, updatedUser: UserAccount, newCode: string, exactMatricule?: string) => {
    const cleanCode = newCode.trim();
    recentlyResetCodesRef.current[targetId] = cleanCode;
    recentlyResetCodesRef.current[updatedUser.id] = cleanCode;
    setData((prev) => {
      if (!prev) return prev;
      let found = false;
      const nextUsers = prev.users.map((u) => {
        if (u.id === updatedUser.id || u.id === targetId) {
          found = true;
          return {
            ...u,
            ...updatedUser,
            adminVisibleCode: cleanCode,
            suspended: false,
          };
        }
        return u;
      });
      if (!found) {
        nextUsers.unshift({
          ...updatedUser,
          adminVisibleCode: cleanCode,
          suspended: false,
        });
      }
      return { ...prev, users: nextUsers };
    });
    setRevealedSecretIds((prev) => ({
      ...prev,
      [targetId]: true,
      [updatedUser.id]: true,
    }));
    setDossierModal((prev) =>
      prev && (prev.user.id === updatedUser.id || prev.user.id === targetId)
        ? { ...prev, user: { ...prev.user, adminVisibleCode: cleanCode, suspended: false } }
        : prev
    );
    const normMat = (exactMatricule || updatedUser.matricule || '').replace(/\s+/g, '').toUpperCase();
    setTestAccountInfo((prev) => {
      if (
        prev &&
        prev.userId !== updatedUser.id &&
        prev.userId !== targetId &&
        (!normMat || prev.exactMatricule !== normMat)
      ) {
        return prev;
      }
      if (!prev && !normMat) return prev;
      return {
        userId: updatedUser.id,
        name: updatedUser.name,
        exactMatricule: normMat || prev?.exactMatricule || '',
        email: updatedUser.email,
        phone: updatedUser.phone,
        status: 'ACTIF & DÉBLOQUÉ (0 essai échoué)',
        suspended: false,
        secretCode: cleanCode,
        failureCount: 0,
        locked: false,
        attemptsRemaining: 3,
        source: 'firestore+serveur',
      };
    });
    setTestAccountCodeRevealed(true);
  };

  const handleResetSecretCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetCodeTarget) return;
    const rawInput = resetCodeInput.trim();
    if (rawInput.length > 0 && !/^\d{4}$/.test(rawInput)) {
      setActionError(tx(lang, 'Le Code Secret doit contenir exactement 4 chiffres (ou laissez vide pour génération automatique).', 'Code Secret esengeli ezala kaka na ba chiffres 4.', 'Secret Code must be exactly 4 digits.', 'Msimbo wa Siri lazima uwe tarakimu 4.'));
      return;
    }
    const targetCode = rawInput || String(1000 + Math.floor(Math.random() * 9000));
    setTestAccountBusy(true);
    setTestAccountError(null);
    setActionError(null);
    try {
      const res = await api.adminResetMemberCode(resetCodeTarget.id, targetCode);
      const fsSync = await syncTestAccountInFirestoreOnline({
        userId: res.user.id,
        matricule: res.exactMatricule || res.user.matricule,
        email: res.user.email,
        phone: res.user.phone,
        newCode: res.newCode,
        unblock: true,
        allowInteractiveAuth: true,
      });
      applyResetCodeLocally(resetCodeTarget.id, res.user, res.newCode, res.exactMatricule);
      const confirmMsg = `Nouveau code créé : ${res.newCode} - Code enregistré`;
      setTestAccountResetNotice(
        fsSync.synced
          ? `${confirmMsg} (Firestore & Serveur)`
          : `${confirmMsg} (Serveur OK — Firestore en attente : ${fsSync.error || 'Connectez Google Admin'})`
      );
      if (fsSync.synced) {
        notifySuccess(confirmMsg);
      } else {
        setActionNotice(confirmMsg);
        setActionError(fsSync.error || `Connectez Google Admin (${ADMIN_FOUNDER_EMAIL}) pour enregistrer dans Firestore.`);
      }
      setResetCodeTarget(null);
      setResetCodeInput('');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur réinitialisation code.', 'Libunga na kobongola code.', 'Error resetting code.', 'Hitilafu ya kubadilisha msimbo.'));
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleUnblockTestAccount = async () => {
    const cleanQuery = testAccountQuery.trim();
    if (!cleanQuery) {
      setTestAccountError(tx(lang, 'Entrez un identifiant ou matricule (ex: NAYO-CL-9121UX7).', 'Kotisa matricule.', 'Enter an ID (e.g. NAYO-CL-9121UX7).', 'Ingiza nambari ya utambulisho.'));
      return;
    }
    setTestAccountBusy(true);
    setTestAccountError(null);
    setActionNotice(null);
    try {
      const res = await api.adminUnblockTestAccount(cleanQuery);
      await syncTestAccountInFirestoreOnline({
        userId: res.user.id,
        matricule: res.exactMatricule,
        email: res.user.email,
        phone: res.user.phone,
        unblock: true,
        allowInteractiveAuth: true,
      });
      const inspected = await api.adminInspectTestAccountSecret(res.exactMatricule || cleanQuery).catch(() => null);
      const effectiveCode = inspected?.secretCode || recentlyResetCodesRef.current[res.user.id] || res.user.adminVisibleCode || '';
      setTestAccountInfo(
        inspected
          ? {
              userId: inspected.userId,
              name: inspected.name,
              exactMatricule: inspected.exactMatricule,
              email: inspected.email,
              phone: inspected.phone,
              status: 'DÉBLOQUÉ (0 essai échoué)',
              suspended: false,
              secretCode: effectiveCode,
              failureCount: 0,
              locked: false,
              attemptsRemaining: res.attemptsRemaining || 3,
              source: inspected.source,
            }
          : {
              userId: res.user.id,
              name: res.user.name,
              exactMatricule: res.exactMatricule,
              email: res.user.email,
              phone: res.user.phone,
              status: 'DÉBLOQUÉ (0 essai échoué)',
              suspended: false,
              secretCode: effectiveCode,
              failureCount: 0,
              locked: false,
              attemptsRemaining: res.attemptsRemaining || 3,
              source: res.source,
            }
      );
      setTestAccountQuery(res.exactMatricule || cleanQuery.replace(/\s+/g, '').toUpperCase());
      notifySuccess(
        tx(
          lang,
          `Compte test ${res.exactMatricule} débloqué · Compteur d'essais remis à 0 (${res.attemptsRemaining} essais disponibles).`,
          `Compte test ${res.exactMatricule} efungwami · Ba essais ezongi 0.`,
          `Test account ${res.exactMatricule} unblocked · Attempts reset to 0.`,
          `Akaunti ya majaribio ${res.exactMatricule} imefunguliwa.`
        )
      );
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : tx(lang, 'Erreur lors du déblocage du compte test.', 'Libunga na kofungola compte test.', 'Failed to unblock test account.', 'Hitilafu kufungua akaunti.');
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleInspectTestAccountSecret = async () => {
    const cleanQuery = testAccountQuery.trim();
    if (!cleanQuery) {
      setTestAccountError(tx(lang, 'Entrez un identifiant ou matricule (ex: NAYO-CL-9121UX7).', 'Kotisa matricule.', 'Enter an ID (e.g. NAYO-CL-9121UX7).', 'Ingiza nambari ya utambulisho.'));
      return;
    }
    setTestAccountBusy(true);
    setTestAccountError(null);
    try {
      const res = await api.adminInspectTestAccountSecret(cleanQuery);
      const effectiveCode = res.secretCode || recentlyResetCodesRef.current[res.userId] || '';
      if (effectiveCode) {
        recentlyResetCodesRef.current[res.userId] = effectiveCode;
      }
      setTestAccountInfo({
        userId: res.userId,
        name: res.name,
        exactMatricule: res.exactMatricule,
        email: res.email,
        phone: res.phone,
        status: res.status,
        suspended: res.suspended,
        secretCode: effectiveCode,
        failureCount: res.failureCount,
        locked: res.locked,
        attemptsRemaining: res.attemptsRemaining,
        source: res.source,
      });
      setTestAccountCodeRevealed(true);
      setTestAccountQuery(res.exactMatricule || cleanQuery.replace(/\s+/g, '').toUpperCase());
      if (effectiveCode) {
        setData((prev) =>
          prev
            ? {
                ...prev,
                users: prev.users.map((u) =>
                  u.id === res.userId ? { ...u, adminVisibleCode: effectiveCode } : u
                ),
              }
            : prev
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : tx(lang, 'Compte introuvable.', 'Compte emonani te.', 'Account not found.', 'Akaunti haikupatikana.');
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleResetTestAccountCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = testAccountInfo?.userId || testAccountQuery.trim();
    const rawCode = testAccountResetInput.trim();
    if (!targetId) return;
    if (rawCode.length > 0 && !/^\d{4}$/.test(rawCode)) {
      setTestAccountError(tx(lang, 'Le nouveau Code Secret doit contenir exactement 4 chiffres (ou laissez vide pour génération automatique).', 'Code Secret esengeli ezala na ba chiffres 4.', 'Secret code must be exactly 4 digits.', 'Msimbo wa Siri lazima uwe tarakimu 4.'));
      return;
    }
    const targetCode = rawCode || String(1000 + Math.floor(Math.random() * 9000));
    setTestAccountBusy(true);
    setTestAccountError(null);
    setTestAccountResetNotice(null);
    try {
      const res = await api.adminResetMemberCode(targetId, targetCode);
      const fsSync = await syncTestAccountInFirestoreOnline({
        userId: res.user.id,
        matricule: res.exactMatricule || testAccountQuery.trim(),
        email: res.user.email,
        phone: res.user.phone,
        newCode: res.newCode,
        unblock: true,
        allowInteractiveAuth: true,
      });
      applyResetCodeLocally(targetId, res.user, res.newCode, res.exactMatricule);
      setTestAccountResetInput('');
      const confirmMsg = `Nouveau code créé : ${res.newCode} - Code enregistré`;
      if (fsSync.synced) {
        setTestAccountResetNotice(`${confirmMsg} (Firestore users/${fsSync.docId || res.user.id} confirmé)`);
        notifySuccess(`${confirmMsg} · ${res.exactMatricule || res.user.name}`);
      } else {
        setTestAccountResetNotice(`${confirmMsg} (Serveur OK)`);
        setTestAccountError(fsSync.error || `Connectez Google Admin (${ADMIN_FOUNDER_EMAIL}) pour enregistrer dans Firestore.`);
      }
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : tx(lang, 'Erreur lors de la réinitialisation du Code Secret.', 'Libunga na kobongola Code Secret.', 'Failed to reset Secret Code.', 'Hitilafu kubadilisha msimbo.');
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleBossPromoteTestToSeller = async () => {
    const cleanQuery = testAccountQuery.trim() || 'NAYO-CL-9121UX7';
    setTestAccountBusy(true);
    setTestAccountError(null);
    setTestAccountResetNotice(null);
    try {
      await api.adminResetMemberCode(cleanQuery, '1234').catch(() => null);
      const assigned = await api.adminAssignCielOuvertTable({
        identifier: cleanQuery,
        formulaId: '10H',
        tableNumber: cleanQuery === 'NAYO-CL-9121UX7' ? 'TBL-9121' : undefined,
        targetRole: 'VENDEUR',
      });
      const fsSync = await syncTestAccountInFirestoreOnline({
        userId: assigned.user.id,
        matricule: assigned.user.matricule || cleanQuery,
        email: assigned.user.email,
        phone: assigned.user.phone,
        newCode: '1234',
        unblock: true,
        role: 'VENDEUR',
        status: 'ACTIF',
        tableNumber: assigned.table.tableNumber,
        formulaId: assigned.table.formulaId,
        allowInteractiveAuth: true,
      }).catch(() => ({ synced: false }));
      setTestAccountResetNotice(
        `Compte ${assigned.user.matricule || cleanQuery} ACTIF en VENDEUR avec Table ${assigned.table.tableNumber} (${assigned.table.formulaId}) · Code 1234 · 0 FC${
          fsSync.synced ? ' · Firestore synchronisé' : ''
        }`
      );
      notifySuccess(`Table ${assigned.table.tableNumber} attribuée gratuitement à ${assigned.user.name}`);
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur attribution table vendeur.';
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setTestAccountBusy(false);
    }
  };

  const handleBossCreateMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bossForm.name.trim()) {
      setTestAccountError('Nom complet requis.');
      return;
    }
    if (!bossForm.phone.trim() && !bossForm.email.trim()) {
      setTestAccountError('Téléphone ou Email requis.');
      return;
    }
    setBossCreateBusy(true);
    setTestAccountError(null);
    setBossCreateResult(null);
    try {
      const res = await api.adminCreateMemberFree({
        name: bossForm.name.trim(),
        phone: bossForm.phone.trim() || undefined,
        email: bossForm.email.trim() || undefined,
        targetRole: bossForm.roleChoice,
        profession: bossForm.shopName.trim() || undefined,
        commune: bossForm.commune.trim() || 'Gombe',
        province: bossForm.province.trim() || 'Kinshasa',
        voterCardRef: bossForm.voterIdRef.trim() || undefined,
        secretCode: /^\d{4}$/.test(bossForm.secretCode.trim()) ? bossForm.secretCode.trim() : undefined,
        photoUrl: bossForm.photoUrl.trim() || undefined,
        formulaId: bossForm.roleChoice === 'VENDEUR' && bossForm.assignTable ? bossForm.formulaId : undefined,
        tableNumber: bossForm.roleChoice === 'VENDEUR' && bossForm.assignTable ? (bossForm.tableNumber.trim() || undefined) : undefined,
      });
      const createdMatricule = res.user.matricule || res.user.id;
      setBossCreateResult({
        matricule: createdMatricule,
        codeSecret: res.newCode,
        tableNumber: res.table?.tableNumber,
        message: 'Compte créé GRATUITEMENT (0 FC) par le Fondateur',
      });
      setBossForm({
        name: '',
        phone: '',
        email: '',
        roleChoice: 'VENDEUR',
        shopName: '',
        commune: 'Gombe',
        province: 'Kinshasa',
        voterIdRef: '',
        secretCode: '',
        photoUrl: '',
        assignTable: true,
        formulaId: '10H',
        tableNumber: '',
      });
      notifySuccess(`Compte créé GRATUITEMENT (0 FC) : ${createdMatricule} · Code ${res.newCode}`);
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur création compte Boss.';
      setTestAccountError(msg);
      notifyError(err, msg);
    } finally {
      setBossCreateBusy(false);
    }
  };

  const handleToggleTableSecretReveal = (memberUser: UserAccount) => {
    const willReveal = !revealedSecretIds[memberUser.id];
    setRevealedSecretIds((prev) => ({
      ...prev,
      [memberUser.id]: willReveal,
    }));
    if (willReveal && (!memberUser.adminVisibleCode || !/^\d{4}$/.test(memberUser.adminVisibleCode))) {
      const lookupKey = memberUser.matricule || memberUser.email || memberUser.phone || memberUser.id;
      void api
        .adminInspectTestAccountSecret(lookupKey)
        .then((res) => {
          if (res.secretCode && /^\d{4}$/.test(res.secretCode)) {
            recentlyResetCodesRef.current[memberUser.id] = res.secretCode;
            recentlyResetCodesRef.current[res.userId] = res.secretCode;
            setData((prev) =>
              prev
                ? {
                    ...prev,
                    users: prev.users.map((u) =>
                      u.id === memberUser.id || u.id === res.userId
                        ? { ...u, adminVisibleCode: res.secretCode }
                        : u
                    ),
                  }
                : prev
            );
          }
        })
        .catch(() => {});
    }
  };

  const handleProviderAction = async (id: string, action: 'ACTIVER' | 'PROLONGER' | 'SUSPENDRE' | 'DESACTIVER') => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminProviderAction(id, action);
      await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      notifySuccess(tx(lang, `Profil ${res.provider.name} (${action}) · Publié sur Firebase - ${formatHeureCongo()}`, `Profil ${res.provider.name} (${action}) · Ebimi na Firebase - ${formatHeureCongo()}`, `Profile ${res.provider.name} (${action}) · Published on Firebase - ${formatHeureCongo()}`, `Wasifu ${res.provider.name} (${action}) - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Action profil temporairement indisponible.', 'Mosala ya profil ezali te sikoyo.', 'Profile action temporarily unavailable.', 'Kitendo cha wasifu hakipatikani kwa sasa.'));
    }
  };

  const handleVerifyProviderTier = async (
    providerId: string,
    approve: boolean,
    opts?: { idVerified?: boolean; whatsappVerified?: boolean }
  ) => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminVerifyProviderTier(providerId, approve, opts);
      await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      const strictOk = isExpertVerifiedStrict(res.provider);
      notifySuccess(
        strictOk
          ? tx(lang, `${res.provider.name} validé EXPERT VÉRIFIÉ ✓ · Publié sur Firebase - ${formatHeureCongo()}`, `${res.provider.name} andimami EXPERT YA SOLO ✓ · Ebimi na Firebase - ${formatHeureCongo()}`, `${res.provider.name} approved VERIFIED EXPERT ✓ · Published on Firebase - ${formatHeureCongo()}`, `${res.provider.name} amethibitishwa ✓ - ${formatHeureCongo()}`)
          : tx(lang, `${res.provider.name} mis à jour · Publié sur Firebase - ${formatHeureCongo()}`, `${res.provider.name} ebongisami · Ebimi na Firebase - ${formatHeureCongo()}`, `${res.provider.name} updated · Published on Firebase - ${formatHeureCongo()}`, `${res.provider.name} amesasishwa - ${formatHeureCongo()}`)
      );
      if (dossierModal && dossierModal.provider?.id === providerId) {
        setDossierModal({ ...dossierModal, provider: res.provider });
      }
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Vérification temporairement indisponible.', 'Kondima ezali te sikoyo.', 'Verification temporarily unavailable.', 'Uthibitishaji haupatikani kwa sasa.'));
    }
  };

  const handleBlockUser = async (userId: string, action: 'BLOCK' | 'UNBLOCK', reason?: string) => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminBlockUser(userId, action, reason);
      notifySuccess(
        action === 'BLOCK'
          ? tx(lang, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) BLOQUÉ.`, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) EKANGAMI.`, `Account ${res.user.name} (${res.user.matricule || res.user.role}) BLOCKED.`, `Akaunti ${res.user.name} imefungwa.`)
          : tx(lang, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) DÉBLOQUÉ.`, `Compte ${res.user.name} (${res.user.matricule || res.user.role}) EFUNGWAMI.`, `Account ${res.user.name} (${res.user.matricule || res.user.role}) UNBLOCKED.`, `Akaunti ${res.user.name} imefunguliwa.`)
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur blocage utilisateur.', 'Libunga na kokanga moto.', 'Error blocking user.', 'Hitilafu ya kufunga mtumiaji.'));
    }
  };

  const handleActivateUser = async (userId: string) => {
    setActionNotice(null);
    setActionError(null);
    try {
      const res = await api.adminActivateUser(userId);
      const matchedProv = data?.providers.find((p) => p.userId === userId);
      if (matchedProv) {
        await publishProviderAndSubscriberOnline({ ...matchedProv, subscriptionStatus: 'ACTIF' }, { requireGoogleAuth: false }).catch(() => {});
      }
      notifySuccess(tx(lang, `Compte ${res.user.name} ACTIVÉ · Publié sur Firebase pour tout le monde - ${formatHeureCongo()}`, `Compte ${res.user.name} EFUNGWAMI · Ebimi na Firebase - ${formatHeureCongo()}`, `Account ${res.user.name} ACTIVATED · Published on Firebase - ${formatHeureCongo()}`, `Akaunti ${res.user.name} imewashwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur activation utilisateur.', 'Libunga na kofungola compte.', 'Error activating user.', 'Hitilafu ya kuwasha akaunti.'));
    }
  };

  const handleDeleteUser = async (user: UserAccount) => {
    setActionNotice(null);
    setActionError(null);
    try {
      const matchedProv = data?.providers.find((p) => p.userId === user.id);
      await api.adminDeleteUser(user.id);
      if (matchedProv) {
        await deleteProviderOnline(matchedProv.id);
      }
      await deleteFirestoreDocAdmin(COLLECTIONS.utilisateurs, user.id).catch(() => {});
      setDeleteConfirmUser(null);
      if (dossierModal?.user.id === user.id) setDossierModal(null);
      notifySuccess(tx(lang, `Profil ${user.name} supprimé de Firebase et du serveur - ${formatHeureCongo()}`, `Profil ${user.name} elongwami na Firebase mpe serveur - ${formatHeureCongo()}`, `Profile ${user.name} deleted from Firebase and server - ${formatHeureCongo()}`, `Wasifu ${user.name} umefutwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur suppression profil sur Firebase.', 'Libunga na kolongola profil na Firebase.', 'Error deleting profile on Firebase.', 'Hitilafu ya kufuta wasifu.'));
    }
  };

  const formatRealAdError = (err: unknown, fallback: string): string => {
    let raw = err instanceof Error ? err.message : String(err || '');
    if (/^\s*\{/.test(raw)) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (parsed?.error) raw = parsed.error;
      } catch {}
    }
    if (/n'existe plus/i.test(raw)) {
      return "Cette publicité n'existe plus, actualisez la liste.";
    }
    if (/publicit[ée]\s+introuvable/i.test(raw)) {
      return 'Publicité introuvable.';
    }
    if (/permission|insufficient|auth\/no-current-user|authInfo|operationType/i.test(raw)) {
      return 'Session Firebase à rafraîchir ou connexion instable. Vos droits Boss serveur restent actifs — réessayez.';
    }
    const cleaned = raw
      .replace(/^(Erreur Firebase\s*:\s*)+/i, '')
      .replace(/^\[[^\]]+\]\s*/g, '')
      .trim();
    return cleaned && !/^\s*\{/.test(cleaned) ? cleaned : fallback;
  };

  const handleRefreshAdsList = async () => {
    setRefreshingAds(true);
    setAdFormError(null);
    setActionError(null);
    try {
      const [fsAds] = await Promise.all([
        fetchOnlineBillboardAds(true).catch(() => [] as BillboardAd[]),
        loadOverview(true),
        loadFirestoreAdminData(false),
      ]);
      if (Array.isArray(fsAds)) {
        setFirestoreBillboardAds(fsAds);
      }
      setAdFormSuccess(tx(lang, `Liste des publicités actualisée - ${formatHeureCongo()}`, `Liste ya ba pubs esalami sika - ${formatHeureCongo()}`, `Ads list refreshed - ${formatHeureCongo()}`, `Orodha imesasishwa - ${formatHeureCongo()}`));
    } catch (err) {
      setAdFormError(formatRealAdError(err, 'Impossible d’actualiser la liste des publicités.'));
    } finally {
      setRefreshingAds(false);
    }
  };

  const handleCreateAdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishingAdRef.current || creatingAd) return;

    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    setActionNotice(null);
    setActionError(null);

    const nomVal = adNomSociete.trim();
    const titleVal = adTitle.trim();
    const descVal = adDesc.trim();
    const lienVal = normalizeClientLink(adLien);
    const prixVal = adPriceLabel.trim();
    const phoneVal = adWhatsapp.trim();

    if (!titleVal) {
      setAdFormError('Indique le titre de la publicité.');
      return;
    }

    const resolvedTitle = titleVal;
    const normTitle = resolvedTitle.toLowerCase();
    const normPhone = phoneVal.replace(/[^\d+]/g, '');
    const dupKey = `${normTitle}::${normPhone}`;
    const nowMs = Date.now();
    const twoMinutesAgoMs = nowMs - 120_000;

    // Anti-doublon client : bloque toute republi identique (même titre + même téléphone) dans les 2 minutes
    const lastLocalMs = recentPublishedMapRef.current.get(dupKey) || 0;
    const hasRecentSameAd =
      lastLocalMs >= twoMinutesAgoMs ||
      (Array.isArray(mergedAdminAds) ? mergedAdminAds : []).some((existing) => {
        if (!existing) return false;
        const exTime = Date.parse(existing.dateCreation || existing.createdAt || '') || 0;
        if (exTime < twoMinutesAgoMs) return false;
        const exTitle = (existing.title || '').trim().toLowerCase();
        const exPhone = (existing.numeroWhatsapp || existing.whatsappLink || '').replace(/[^\d+]/g, '');
        return exTitle === normTitle && exPhone === normPhone;
      });

    if (hasRecentSameAd) {
      setAdFormError('Doublon bloqué : une pub avec le même titre et le même téléphone a déjà été publiée il y a moins de 2 minutes.');
      return;
    }

    try {
      await ensureFreshFirebaseAdminToken({
        interactive: true,
        preferPopupImmediately: !isFirebaseAdminSignedIn(),
      });
      setFirebaseAdminConnected(true);
    } catch (authErr) {
      setAdFormError(
        authErr instanceof Error
          ? authErr.message
          : `Connexion Google Admin (${ADMIN_FOUNDER_EMAIL}) annulée ou bloquée. Cliquez sur « Vider le cache & Reconnecter Admin ».`
      );
      return;
    }

    publishingAdRef.current = true;
    setCreatingAd(true);
    stopVoiceRecording();
    stopVoicePreviewPlayback();
    const abortController = new AbortController();
    adUploadAbortRef.current = abortController;

    const uploadedImageUrls: string[] = [];
    let finalVideoUrl = '';
    let finalAudioUrl = '';
    let finalSonType: AdSoundType = 'vide';
    let finalSonPretLabel: AdPresetSoundName | '' = '';
    const nonBlockingWarnings: string[] = [];

    try {
      // ÉTAPE 1 : Upload séquentiel des photos UNE PAR UNE (attendre 100% chacune)
      const photoFilesToUpload: File[] = selectedPhotos.map((p) => p.file);
      if (photoFilesToUpload.length === 0 && selectedPhotoFile) {
        photoFilesToUpload.push(selectedPhotoFile);
      }
      for (let idx = 0; idx < photoFilesToUpload.length; idx += 1) {
        const photoFile = photoFilesToUpload[idx];
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi photo ${idx + 1}/${photoFilesToUpload.length} (${photoFile.name})...`);
        try {
          const compressedPhoto = await compressPhotoForBillboard(photoFile);
          const photoUrl = await uploadBillboardMediaToStorage(compressedPhoto, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Photo ${idx + 1}/${photoFilesToUpload.length} : ${pct}%`);
            },
            onRetryAttempt: (attempt, maxRetries) => {
              setAdUploadLabel(`Nouvelle tentative photo ${idx + 1} (${attempt}/${maxRetries})...`);
            },
          });
          if (photoUrl) {
            uploadedImageUrls.push(photoUrl);
          } else {
            nonBlockingWarnings.push(`Photo ${idx + 1} non envoyée`);
          }
        } catch (photoErr) {
          console.warn('Photo upload warning (no disconnect):', photoErr);
          nonBlockingWarnings.push(`Photo ${idx + 1} non envoyée`);
        }
      }

      const finalImageUrls =
        uploadedImageUrls.length > 0 ? uploadedImageUrls.slice(0, MAX_BILLBOARD_PHOTOS) : [DEFAULT_NAYO_AD_IMAGE];
      const finalImageUrl = finalImageUrls[0];
      const uploadedRealPhoto = uploadedImageUrls.length > 0;

      // ÉTAPE 2 : Upload vidéo obligatoire si sélectionnée — bloque la publication si échec
      if (selectedVideoFile) {
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi vidéo (${selectedVideoFile.name})...`);
        try {
          const videoUrl = await uploadBillboardMediaToStorage(selectedVideoFile, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Envoi vidéo : ${pct}%`);
            },
            onRetryAttempt: (attempt, maxRetries) => {
              setAdUploadLabel(`Nouvelle tentative vidéo ${attempt}/${maxRetries}...`);
            },
          });
          if (!videoUrl) {
            setAdFormError('Échec upload, réessaie');
            return;
          }
          finalVideoUrl = videoUrl;
        } catch (videoErr) {
          console.error('Video upload failed (publish blocked):', videoErr);
          const detail = formatRealAdError(videoErr, '');
          setAdFormError(detail ? `Échec upload, réessaie — ${detail}` : 'Échec upload, réessaie');
          return;
        }
      }

      // ÉTAPE 3 : Upload son/voix/musique/son prêt séquentiellement (attendre 100%)
      let audioFileToUpload: File | null = null;
      if (adSoundChoice === 'voix_boss' && recordedVoiceFile && (recordedVoiceKept || recordedVoiceDurationSec > 0)) {
        audioFileToUpload = recordedVoiceFile;
        finalSonType = 'voix_boss';
      } else if (adSoundChoice === 'musique' && selectedAudioFile) {
        audioFileToUpload = selectedAudioFile;
        finalSonType = 'musique';
      } else if (adSoundChoice === 'son_pret' && selectedPresetSound !== 'Aucun') {
        audioFileToUpload = generatePresetSoundFile(selectedPresetSound);
        finalSonType = 'son_pret';
        finalSonPretLabel = selectedPresetSound;
      }

      if (audioFileToUpload) {
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi audio (${audioFileToUpload.name})...`);
        try {
          const audioUrl = await uploadBillboardMediaToStorage(audioFileToUpload, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Envoi audio : ${pct}%`);
            },
            onRetryAttempt: (attempt, maxRetries) => {
              setAdUploadLabel(`Nouvelle tentative audio ${attempt}/${maxRetries}...`);
            },
          });
          if (audioUrl) {
            finalAudioUrl = audioUrl;
          } else {
            finalSonType = 'vide';
            finalSonPretLabel = '';
            nonBlockingWarnings.push('Audio non envoyé');
          }
        } catch (audioErr) {
          console.warn('Audio upload failed without disconnect:', audioErr);
          finalAudioUrl = '';
          finalSonType = 'vide';
          finalSonPretLabel = '';
          nonBlockingWarnings.push('Audio non envoyé');
        }
      }

      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);

      // ÉTAPE 4 : Calcul durée / expiration + écriture unique dans panneau_publicitaire
      const publishDate = new Date();
      const datePublicationIso = publishDate.toISOString();
      const safeDureeNombre = Math.max(1, Math.min(999, Math.round(Number(adDurationNumber) || 7)));
      const dateExpirationIso = adHasExpiration
        ? computeAdExpirationIso(publishDate, safeDureeNombre, adDurationUnit)
        : '';

      const finalMediaItems: AdMediaItem[] = [];
      if (finalVideoUrl) {
        finalMediaItems.push({
          id: `med-v-${Date.now()}`,
          type: 'VIDEO',
          dataUrl: finalVideoUrl,
          mediaUrl: finalVideoUrl,
          durationSec: selectedVideoDurationSec,
        });
      }
      finalImageUrls.forEach((imgUrl, idx) => {
        if (uploadedRealPhoto || finalMediaItems.length === 0) {
          finalMediaItems.push({
            id: `med-p-${Date.now()}-${idx}`,
            type: 'PHOTO',
            dataUrl: imgUrl,
            mediaUrl: imgUrl,
          });
        }
      });
      if (finalMediaItems.length === 0) {
        finalMediaItems.push({
          id: `med-p-def-${Date.now()}`,
          type: 'PHOTO',
          dataUrl: DEFAULT_NAYO_AD_IMAGE,
          mediaUrl: DEFAULT_NAYO_AD_IMAGE,
        });
      }

      const primaryMediaType: AdMediaType = finalVideoUrl && !uploadedRealPhoto ? 'VIDEO' : 'PHOTO';
      const primaryMediaUrl = primaryMediaType === 'VIDEO' ? finalVideoUrl : finalImageUrl;

      const res = await api.adminCreateAd({
        adType: 'externe',
        nomSociete: nomVal || resolvedTitle,
        numeroWhatsapp: phoneVal,
        isFounderAd: false,
        mediaType: primaryMediaType,
        mediaUrl: primaryMediaUrl,
        mediaItems: finalMediaItems,
        imageUrl: finalImageUrl,
        imageUrls: finalImageUrls,
        videoUrl: finalVideoUrl || undefined,
        audioUrl: finalAudioUrl || undefined,
        sonType: finalSonType,
        sonPretLabel: finalSonPretLabel || undefined,
        lien: lienVal || undefined,
        aExpiration: adHasExpiration,
        dureeNombre: safeDureeNombre,
        dureeUnite: adDurationUnit,
        datePublication: datePublicationIso,
        dateExpiration: dateExpirationIso,
        position: 'HAUT',
        title: resolvedTitle,
        description: descVal,
        photoDataUrl: finalImageUrl,
        videoDataUrl: finalVideoUrl || undefined,
        videoDurationSec: finalVideoUrl ? selectedVideoDurationSec : undefined,
        whatsappLink: phoneVal || undefined,
        targetScope: 'RDC',
        zone_secrete: adZoneSecrete,
        province_secrete: adZoneSecrete === 'PROVINCE' ? adProvinceSecrete : undefined,
        pays_secret: adZoneSecrete === 'PAYS' ? adPaysSecret : undefined,
        ville_secrete: adVilleSecrete.trim() || undefined,
        durationDays: 30,
        priceLabel: prixVal || undefined,
        pinnedTop: true,
        targetBlock: 'experts',
        status: 'ACTIVE',
      });

      let firestoreSynced = false;
      let firestoreSyncWarning: string | null = null;
      let publishedOnlineAd: BillboardAd | null = null;

      try {
        const syncResult = await publishBillboardAdOnline(
          {
            ...res.ad,
            nomSociete: nomVal || resolvedTitle,
            numeroWhatsapp: phoneVal,
            priceLabel: prixVal || undefined,
            description: descVal,
            lien: lienVal || undefined,
            zone_secrete: adZoneSecrete,
            province_secrete: adZoneSecrete === 'PROVINCE' ? adProvinceSecrete : undefined,
            pays_secret: adZoneSecrete === 'PAYS' ? adPaysSecret : undefined,
            ville_secrete: adVilleSecrete.trim() || undefined,
            imageUrl: finalImageUrl,
            imageUrls: finalImageUrls,
            videoUrl: finalVideoUrl || undefined,
            audioUrl: finalAudioUrl || undefined,
            sonType: finalSonType,
            sonPretLabel: finalSonPretLabel || undefined,
            aExpiration: adHasExpiration,
            dureeNombre: safeDureeNombre,
            dureeUnite: adDurationUnit,
            datePublication: datePublicationIso,
            dateExpiration: dateExpirationIso,
            mediaUrl: primaryMediaUrl,
            photoDataUrl: finalImageUrl,
            videoDataUrl: finalVideoUrl || undefined,
            mediaItems: finalMediaItems,
            mediaType: primaryMediaType,
          },
          { requireGoogleAuth: true }
        );
        publishedOnlineAd = syncResult.ad;
        firestoreSynced = syncResult.firestoreSynced;
        if (!syncResult.firestoreSynced) {
          setAdFormError(syncResult.firestoreSyncError || 'Échec upload, réessaie');
          return;
        }
      } catch (syncErr) {
        console.error('publishBillboardAdOnline error:', syncErr);
        setAdFormError(formatRealAdError(syncErr, 'Échec upload, réessaie'));
        return;
      }

      if (firestoreSynced && publishedOnlineAd && publishedOnlineAd.id) {
        setFirestoreBillboardAds((prev) => {
          const rest = (Array.isArray(prev) ? prev : []).filter((item) => item && item.id !== publishedOnlineAd!.id);
          return [publishedOnlineAd!, ...rest];
        });
      }

      recentPublishedMapRef.current.set(dupKey, Date.now());

      // ÉTAPE 5 : Vider complètement le formulaire et afficher le vrai résultat de sauvegarde
      setAdNomSociete('');
      setAdTitle('');
      setAdDesc('');
      setAdLien('');
      setAdPriceLabel('');
      setAdWhatsapp('');
      setAdZoneSecrete('INTERNATIONAL');
      setAdProvinceSecrete('Kinshasa');
      setAdPaysSecret('RDC');
      setAdVilleSecrete('');
      clearSelectedPhoto();
      setSelectedVideoFile(null);
      setSelectedVideoDurationSec(15);
      setAdSoundChoice('vide');
      setSelectedAudioFile(null);
      setSelectedAudioDurationSec(0);
      setSelectedPresetSound('Aucun');
      resetVoiceRecordingState();
      setAdHasExpiration(false);
      setAdDurationNumber('7');
      setAdDurationUnit('Jours');
      setAdPhoto('');
      setAdVideo('');
      setAdMediaItems([]);
      setAdVideoDuration(undefined);
      setAdUploadSuccessMsg(null);

      if (nonBlockingWarnings.length > 0) {
        setAdVideoError(nonBlockingWarnings.join(' · '));
      }
      if (firestoreSyncWarning) {
        setAdFormError(firestoreSyncWarning);
        setAdFormSuccess(firestoreSynced ? 'Publiée' : null);
      } else {
        setAdFormError(null);
        setAdFormSuccess('Publiée');
        notifySuccess(`Publiée - ${formatHeureCongo()}`);
      }
      loadOverview(true);
      void loadFirestoreAdminData(false);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) {
            setFirestoreBillboardAds((prev) => {
              const byId = new Map<string, BillboardAd>();
              for (const existing of prev) {
                if (existing && existing.id) byId.set(existing.id, existing);
              }
              for (const onlineAd of ads) {
                if (onlineAd && onlineAd.id) byId.set(onlineAd.id, onlineAd);
              }
              return Array.from(byId.values());
            });
          }
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      const msg = formatRealAdError(err, tx(lang, 'échec de publication de la publicité.', 'pub ebimi te.', 'ad publication failed.', 'kuchapisha kumeshindwa.'));
      setAdFormError(msg);
    } finally {
      if (adUploadAbortRef.current === abortController) {
        adUploadAbortRef.current = null;
      }
      publishingAdRef.current = false;
      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);
      setCreatingAd(false);
    }
  };

  const handleStartEditAd = async (ad: BillboardAd) => {
    if (!ad?.id) return;
    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    setActionError(null);
    resetVoiceRecordingState();
    setLoadingEditAdId(ad.id);
    try {
      const fsAd = (await fetchBillboardAdByIdOnline(ad.id).catch(() => null)) || ad;
      if (!fsAd) {
        setAdFormError("Cette publicité n'existe plus, actualise la liste.");
        return;
      }
      const mediaList = Array.isArray(fsAd.mediaItems) ? fsAd.mediaItems : [];
      const collectedUrls = Array.from(
        new Set([
          ...(Array.isArray(fsAd.imageUrls) ? fsAd.imageUrls : []),
          ...mediaList.filter((m) => m.type === 'PHOTO').map((m) => m.mediaUrl || m.dataUrl || ''),
          fsAd.imageUrl || '',
          fsAd.photoDataUrl || '',
        ].filter((u) => Boolean(u && !u.startsWith('blob:'))))
      ).slice(0, MAX_BILLBOARD_PHOTOS);
      const existingImageUrl = collectedUrls[0] || DEFAULT_NAYO_AD_IMAGE;
      const existingVideoUrl =
        fsAd.videoUrl ||
        fsAd.videoDataUrl ||
        mediaList.find((m) => m.type === 'VIDEO')?.mediaUrl ||
        mediaList.find((m) => m.type === 'VIDEO')?.dataUrl ||
        (fsAd.mediaType === 'VIDEO' ? fsAd.mediaUrl : '') ||
        '';
      let existingVideoName = '';
      if (existingVideoUrl) {
        try {
          const cleanPath = existingVideoUrl.split('?')[0].split('/').pop() || '';
          const decoded = decodeURIComponent(cleanPath);
          existingVideoName = decoded.length > 60 ? `${decoded.slice(0, 57)}...` : decoded;
        } catch {
          existingVideoName = 'Vidéo actuelle gardée';
        }
        if (!existingVideoName || existingVideoName.startsWith('data:')) {
          existingVideoName = 'Vidéo actuelle gardée';
        }
      }

      if (editingAd?.newPhotoPreviewUrl) {
        try {
          URL.revokeObjectURL(editingAd.newPhotoPreviewUrl);
        } catch {}
      }
      editingAd?.newPhotoItems.forEach((p) => {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {}
      });

      const existingAudioUrl = fsAd.audioUrl || '';
      const existingSonType: AdSoundType = fsAd.sonType || (existingAudioUrl ? 'musique' : 'vide');
      const existingSonPretLabel: AdPresetSoundName | '' = fsAd.sonPretLabel || '';

      setEditingAd({
        id: fsAd.id,
        title: fsAd.title || '',
        nomSociete: fsAd.nomSociete || fsAd.providerName || '',
        description: fsAd.description || '',
        lien: fsAd.lien || '',
        priceLabel: fsAd.priceLabel || '',
        position: fsAd.position || 'HAUT',
        status: fsAd.status || 'ACTIVE',
        whatsappLink: fsAd.numeroWhatsapp || fsAd.whatsappLink || '',
        startDate: fsAd.startDate || (fsAd.startAt ? fsAd.startAt.slice(0, 10) : ''),
        endDate: fsAd.endDate || (fsAd.endAt ? fsAd.endAt.slice(0, 10) : ''),
        targetScope: fsAd.targetScope || 'RDC',
        targetProvince: fsAd.targetProvince || 'Kinshasa',
        targetCommune: fsAd.targetCommune || 'Gombe',
        zone_secrete: fsAd.zone_secrete || 'INTERNATIONAL',
        province_secrete: fsAd.province_secrete || 'Kinshasa',
        pays_secret: fsAd.pays_secret || 'RDC',
        ville_secrete: fsAd.ville_secrete || '',
        durationDays: fsAd.durationDays || 30,
        pinnedTop: Boolean(fsAd.pinnedTop),
        existingImageUrl,
        keptImageUrls: collectedUrls,
        newPhotoItems: [],
        existingVideoUrl,
        existingVideoName,
        removeVideo: false,
        existingMediaItems: mediaList,
        newPhotoFile: null,
        newPhotoPreviewUrl: '',
        newVideoFile: null,
        newVideoDurationSec: fsAd.videoDurationSec || 15,
        existingAudioUrl,
        existingSonType,
        existingSonPretLabel,
        editSoundChoice: existingAudioUrl ? 'keep' : 'vide',
        editAudioFile: null,
        editAudioDurationSec: 0,
        editPresetSound: existingSonPretLabel && existingSonPretLabel !== 'Aucun' ? existingSonPretLabel : 'Aucun',
        editRecordedVoiceFile: null,
        editRecordedVoiceDurationSec: 0,
        aExpiration: Boolean(fsAd.aExpiration),
        dureeNombre: String(fsAd.dureeNombre && fsAd.dureeNombre > 0 ? fsAd.dureeNombre : 7),
        dureeUnite: fsAd.dureeUnite || 'Jours',
        datePublication: fsAd.datePublication || fsAd.dateCreation || fsAd.createdAt || new Date().toISOString(),
        dateExpiration: fsAd.dateExpiration || '',
      });
    } catch (err) {
      setAdFormError(formatRealAdError(err, "Impossible de charger cette publicité."));
    } finally {
      setLoadingEditAdId(null);
    }
  };

  const handleAdAction = async (
    id: string,
    action: 'ACTIVER' | 'PAUSER' | 'TERMINER' | 'REFUSER' | 'SUSPENDRE' | 'PROLONGER' | 'TOGGLE_PIN'
  ) => {
    setActionNotice(null);
    setActionError(null);
    setAdFormError(null);
    try {
      const targetAd = mergedAdminAds.find((a) => a.id === id) || null;
      const localRes = await api.adminAdAction(id, action, targetAd || undefined).catch(() => null);
      let updatedAd: BillboardAd | null = localRes?.ad || null;
      if (!updatedAd && targetAd) {
        const nextStatus: BillboardAd['status'] =
          action === 'ACTIVER'
            ? 'ACTIVE'
            : action === 'PAUSER'
              ? 'EN PAUSE'
              : action === 'TERMINER'
                ? 'TERMINÉE'
                : action === 'REFUSER'
                  ? 'REFUSÉE'
                  : action === 'SUSPENDRE'
                    ? 'SUSPENDUE'
                    : targetAd.status;
        const nextPinned = action === 'TOGGLE_PIN' ? !Boolean(targetAd.pinnedTop) : Boolean(targetAd.pinnedTop);
        updatedAd = {
          ...targetAd,
          status: nextStatus,
          pinnedTop: nextPinned,
        };
      }
      if (!updatedAd) {
        setAdFormError("Cette publicité n'existe plus, actualise la liste.");
        return;
      }
      if (localRes?.ad) {
        await updateBillboardAdStatusOnline(updatedAd).catch(() => null);
      } else {
        await updateBillboardAdStatusOnline(updatedAd);
      }
      const msg =
        action === 'TOGGLE_PIN'
          ? updatedAd.pinnedTop
            ? tx(lang, `Publicité « ${updatedAd.title} » mise en avant ★ - ${formatHeureCongo()}`, `Pub « ${updatedAd.title} » etiami liboso ★ - ${formatHeureCongo()}`, `Ad "${updatedAd.title}" pinned to top ★ - ${formatHeureCongo()}`, `Tangazo "${updatedAd.title}" limebandikwa juu ★ - ${formatHeureCongo()}`)
            : tx(lang, `Publicité « ${updatedAd.title} » retirée de la une - ${formatHeureCongo()}`, `Pub « ${updatedAd.title} » elongwami na liboso - ${formatHeureCongo()}`, `Ad "${updatedAd.title}" unpinned - ${formatHeureCongo()}`, `Tangazo "${updatedAd.title}" limeondolewa juu - ${formatHeureCongo()}`)
          : tx(lang, `Publicité « ${updatedAd.title} » (${updatedAd.status}) · Mise à jour effectuée - ${formatHeureCongo()}`, `Pub « ${updatedAd.title} » (${updatedAd.status}) · Ebongisami - ${formatHeureCongo()}`, `Ad "${updatedAd.title}" (${updatedAd.status}) · Updated - ${formatHeureCongo()}`, `Tangazo "${updatedAd.title}" (${updatedAd.status}) - ${formatHeureCongo()}`);
      setAdFormSuccess(msg);
      notifySuccess(msg);
      loadOverview(true);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) setFirestoreBillboardAds(ads);
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      setAdFormError(formatRealAdError(err, tx(lang, 'mise à jour campagne refusée.', 'pub ebongisami te.', 'campaign update denied.', 'kusasisha kumekataliwa.')));
    }
  };

  const handleExtendAdDurationSubmit = async (adId: string) => {
    if (!adId || extendingAdBusy) return;
    setAdFormError(null);
    setExtendingAdBusy(true);
    try {
      const safeNombre = Math.max(1, Math.min(999, Math.round(Number(extendNombreInput) || 1)));
      const targetAd = mergedAdminAds.find((a) => a.id === adId) || null;
      const computedExpIso = computeAdExpirationIso(new Date(), safeNombre, extendUniteInput);
      const srvRes = await api
        .adminUpdateAd(adId, {
          aExpiration: true,
          dureeNombre: safeNombre,
          dureeUnite: extendUniteInput,
          dateExpiration: computedExpIso,
          adSnapshot: targetAd || undefined,
        })
        .catch(() => null);
      const fsUpdated = await extendBillboardAdDurationOnline(adId, safeNombre, extendUniteInput).catch(() => null);
      const resolvedExp = srvRes?.ad?.dateExpiration || fsUpdated?.dateExpiration || computedExpIso;
      if (!srvRes?.ad && !fsUpdated && !targetAd) {
        setAdFormError('Impossible de prolonger cette publicité.');
        return;
      }
      setExtendingAdId(null);
      const expStr = formatExpirationDateFr(resolvedExp);
      setAdFormSuccess(`Durée prolongée (${expStr})`);
      notifySuccess(`Durée prolongée (${expStr}) - ${formatHeureCongo()}`);
      loadOverview(true);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) setFirestoreBillboardAds(ads);
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      setAdFormError(formatRealAdError(err, 'Impossible de prolonger cette publicité.'));
    } finally {
      setExtendingAdBusy(false);
    }
  };

  const handleSaveEditAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAd || savingEditAd) return;

    setActionError(null);
    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    setSavingEditAd(true);
    stopVoiceRecording();
    stopVoicePreviewPlayback();

    const abortController = new AbortController();
    adUploadAbortRef.current = abortController;
    const warnings: string[] = [];

    const nextImageUrls: string[] = [...editingAd.keptImageUrls];
    let finalVideoUrl = editingAd.removeVideo ? '' : editingAd.existingVideoUrl || '';
    let finalAudioUrl = editingAd.existingAudioUrl || '';
    let finalSonType: AdSoundType = editingAd.existingSonType || (finalAudioUrl ? 'musique' : 'vide');
    let finalSonPretLabel: AdPresetSoundName | '' = editingAd.existingSonPretLabel || '';

    try {
      // 1. Photos nouvellement ajoutées (1 par 1)
      for (let i = 0; i < editingAd.newPhotoItems.length; i += 1) {
        const photoItem = editingAd.newPhotoItems[i];
        if (nextImageUrls.length >= MAX_BILLBOARD_PHOTOS) break;
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi photo ${i + 1}/${editingAd.newPhotoItems.length} (${photoItem.file.name})...`);
        try {
          const compressed = await compressPhotoForBillboard(photoItem.file);
          const uploadedPhotoUrl = await uploadBillboardMediaToStorage(compressed, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Photo ${i + 1}/${editingAd.newPhotoItems.length} : ${pct}%`);
            },
          });
          if (uploadedPhotoUrl) {
            nextImageUrls.push(uploadedPhotoUrl);
          } else {
            throw new Error(`Photo ${i + 1} non envoyée.`);
          }
        } catch (photoErr) {
          setAdFormSuccess(null);
          setAdVideoError(null);
          setAdFormError(formatRealAdError(photoErr, `Échec d'envoi de la photo ${i + 1}.`));
          return;
        }
      }

      const resolvedImageUrls = nextImageUrls.length > 0 ? nextImageUrls.slice(0, MAX_BILLBOARD_PHOTOS) : [DEFAULT_NAYO_AD_IMAGE];
      const finalImageUrl = resolvedImageUrls[0];

      // 2. Nouvelle vidéo si remplacée (si échec, arrêter sans dire Modifiée)
      if (editingAd.newVideoFile) {
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi vidéo (${editingAd.newVideoFile.name})...`);
        try {
          const uploadedVideoUrl = await uploadBillboardMediaToStorage(editingAd.newVideoFile, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Envoi vidéo : ${pct}%`);
            },
          });
          if (!uploadedVideoUrl) {
            throw new Error('Vidéo trop lourde ou connexion interrompue.');
          }
          finalVideoUrl = uploadedVideoUrl;
        } catch (videoErr) {
          const reason = formatRealAdError(videoErr, 'Vidéo trop lourde ou connexion interrompue.');
          setAdFormSuccess(null);
          setAdVideoError(null);
          setAdFormError(`Échec, ancienne vidéo gardée : ${reason}`);
          return;
        }
      }

      // 3. Son (garder / retirer / voix / MP3 / son prêt)
      if (editingAd.editSoundChoice === 'vide') {
        finalAudioUrl = '';
        finalSonType = 'vide';
        finalSonPretLabel = '';
      } else if (editingAd.editSoundChoice !== 'keep') {
        let audioToUpload: File | null = null;
        if (editingAd.editSoundChoice === 'voix_boss') {
          const voiceFile =
            editingAd.editRecordedVoiceFile ||
            (voiceRecorderTarget === 'edit' && recordedVoiceFile ? recordedVoiceFile : null);
          if (voiceFile) {
            audioToUpload = voiceFile;
            finalSonType = 'voix_boss';
            finalSonPretLabel = '';
          }
        } else if (editingAd.editSoundChoice === 'musique' && editingAd.editAudioFile) {
          audioToUpload = editingAd.editAudioFile;
          finalSonType = 'musique';
          finalSonPretLabel = '';
        } else if (editingAd.editSoundChoice === 'son_pret') {
          if (editingAd.editPresetSound === 'Aucun') {
            finalAudioUrl = '';
            finalSonType = 'vide';
            finalSonPretLabel = '';
          } else {
            audioToUpload = generatePresetSoundFile(editingAd.editPresetSound);
            finalSonType = 'son_pret';
            finalSonPretLabel = editingAd.editPresetSound;
          }
        }

        if (audioToUpload) {
          setAdUploading(true);
          setAdUploadProgress(0);
          setAdUploadLabel(`Envoi audio (${audioToUpload.name})...`);
          try {
            const uploadedAudioUrl = await uploadBillboardMediaToStorage(audioToUpload, {
              signal: abortController.signal,
              onStatusNotice: (notice) => setAdUploadLabel(notice),
              onProgress: (pct) => {
                setAdUploadProgress(pct);
                setAdUploadLabel(`Envoi audio : ${pct}%`);
              },
            });
            if (uploadedAudioUrl) {
              finalAudioUrl = uploadedAudioUrl;
            } else {
              warnings.push('Audio non envoyé, ancien son gardé');
            }
          } catch {
            warnings.push('Audio non envoyé, ancien son gardé');
          }
        }
      }

      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);

      const finalMediaItems: AdMediaItem[] = [];
      if (finalVideoUrl) {
        finalMediaItems.push({
          id: `${editingAd.id}-vid`,
          type: 'VIDEO',
          mediaUrl: isHttpsStorageUrl(finalVideoUrl) || undefined,
          dataUrl: finalVideoUrl,
          durationSec: editingAd.newVideoDurationSec,
        });
      }
      resolvedImageUrls.forEach((imgUrl, idx) => {
        if (nextImageUrls.length > 0 || finalMediaItems.length === 0) {
          finalMediaItems.push({
            id: `${editingAd.id}-img-${idx}`,
            type: 'PHOTO',
            mediaUrl: isHttpsStorageUrl(imgUrl) || undefined,
            dataUrl: imgUrl,
          });
        }
      });

      const finalMediaType: AdMediaType =
        finalVideoUrl && nextImageUrls.length === 0 ? 'VIDEO' : 'PHOTO';
      const safeDureeNombre = Math.max(1, Math.min(999, Math.round(Number(editingAd.dureeNombre) || 7)));
      const nextDateExpiration = editingAd.aExpiration
        ? computeAdExpirationIso(new Date(), safeDureeNombre, editingAd.dureeUnite)
        : '';
      const resolvedLien = normalizeClientLink(editingAd.lien);

      const existingSnapshot = mergedAdminAds.find((a) => a.id === editingAd.id);
      const srvRes = await api.adminUpdateAd(editingAd.id, {
        title: editingAd.title.trim(),
        description: editingAd.description.trim(),
        lien: resolvedLien,
        priceLabel: editingAd.priceLabel.trim(),
        position: editingAd.position,
        status: editingAd.status || 'ACTIVE',
        whatsappLink: editingAd.whatsappLink.trim(),
        startDate: editingAd.startDate || undefined,
        endDate: editingAd.endDate || undefined,
        targetScope: editingAd.targetScope,
        targetProvince: editingAd.targetProvince,
        targetCommune: editingAd.targetCommune,
        zone_secrete: editingAd.zone_secrete,
        province_secrete: editingAd.zone_secrete === 'PROVINCE' ? editingAd.province_secrete : undefined,
        pays_secret: editingAd.zone_secrete === 'PAYS' ? editingAd.pays_secret : undefined,
        ville_secrete: editingAd.ville_secrete.trim() || undefined,
        durationDays: editingAd.durationDays,
        pinnedTop: editingAd.pinnedTop,
        imageUrl: finalImageUrl,
        imageUrls: resolvedImageUrls,
        videoUrl: finalVideoUrl,
        audioUrl: finalAudioUrl,
        sonType: finalSonType,
        sonPretLabel: finalSonPretLabel,
        aExpiration: editingAd.aExpiration,
        dureeNombre: safeDureeNombre,
        dureeUnite: editingAd.dureeUnite,
        dateExpiration: nextDateExpiration,
        mediaUrl: finalImageUrl || finalVideoUrl,
        photoDataUrl: finalImageUrl,
        videoDataUrl: finalVideoUrl || undefined,
        mediaItems: finalMediaItems,
        adSnapshot: existingSnapshot,
      }).catch(() => null);

      const fsUpdatedAd = await updateBillboardAdOnline(editingAd.id, {
        title: editingAd.title.trim(),
        description: editingAd.description.trim(),
        lien: resolvedLien,
        priceLabel: editingAd.priceLabel.trim(),
        position: editingAd.position,
        status: editingAd.status || 'ACTIVE',
        whatsappLink: editingAd.whatsappLink.trim(),
        startDate: editingAd.startDate || undefined,
        endDate: editingAd.endDate || undefined,
        targetScope: editingAd.targetScope,
        targetProvince: editingAd.targetProvince,
        targetCommune: editingAd.targetCommune,
        zone_secrete: editingAd.zone_secrete,
        province_secrete: editingAd.zone_secrete === 'PROVINCE' ? editingAd.province_secrete : '',
        pays_secret: editingAd.zone_secrete === 'PAYS' ? editingAd.pays_secret : '',
        ville_secrete: editingAd.ville_secrete.trim(),
        durationDays: editingAd.durationDays,
        pinnedTop: editingAd.pinnedTop,
        imageUrl: finalImageUrl,
        imageUrls: resolvedImageUrls,
        videoUrl: finalVideoUrl,
        audioUrl: finalAudioUrl,
        sonType: finalSonType,
        sonPretLabel: finalSonPretLabel,
        aExpiration: editingAd.aExpiration,
        dureeNombre: safeDureeNombre,
        dureeUnite: editingAd.dureeUnite,
        datePublication: editingAd.datePublication,
        dateExpiration: nextDateExpiration,
        mediaType: finalMediaType,
        mediaItems: finalMediaItems,
      }).catch(() => null);

      const updatedOnlineAd = srvRes?.ad || fsUpdatedAd;
      if (!updatedOnlineAd) {
        throw new Error('Impossible de sauvegarder cette publicité.');
      }

      const editedId = editingAd.id;
      setFirestoreBillboardAds((prev) => prev.map((a) => (a.id === editedId ? updatedOnlineAd : a)));
      setData((prev) =>
        prev
          ? {
              ...prev,
              billboardAds: (prev.billboardAds || []).map((a) => (a.id === editedId ? updatedOnlineAd : a)),
            }
          : prev
      );
      closeEditingAd();
      if (warnings.length > 0) {
        setAdFormSuccess(null);
        setAdVideoError(null);
        setAdFormError(warnings.join(' · '));
      } else {
        setAdFormError(null);
        setAdVideoError(null);
        setAdAudioError(null);
        setAdFormSuccess('Modification réussie.');
      }
      loadOverview(true);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) setFirestoreBillboardAds(ads);
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      setAdFormSuccess(null);
      setAdVideoError(null);
      setAdFormError(formatRealAdError(err, 'Échec de la modification.'));
    } finally {
      if (adUploadAbortRef.current === abortController) {
        adUploadAbortRef.current = null;
      }
      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);
      setSavingEditAd(false);
    }
  };

  const handleDeleteAd = async (ad: BillboardAd) => {
    setActionError(null);
    setActionNotice(null);
    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    try {
      const srvDel = await api.adminDeleteAd(ad.id).catch(() => null);
      markAdIdLocallyDeleted(ad.id);
      if (srvDel || getAuthToken()) {
        await deleteBillboardAdOnline(ad.id).catch(() => null);
      } else {
        await deleteBillboardAdOnline(ad.id);
      }
      setFirestoreBillboardAds((prev) => prev.filter((item) => item.id !== ad.id));
      setData((prev) =>
        prev
          ? {
              ...prev,
              billboardAds: (prev.billboardAds || []).filter((item) => item.id !== ad.id),
            }
          : prev
      );
      if (editingAd?.id === ad.id) {
        closeEditingAd();
      }
      setAdFormSuccess('Suppression réussie.');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      setAdFormSuccess(null);
      setAdFormError(formatRealAdError(err, 'Suppression impossible, vérifiez votre connexion.'));
    }
  };

  const handleCreatePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartnerName.trim()) return;
    setSavingPartner(true);
    setActionError(null);
    try {
      const res = await api.adminCreatePartner({
        name: newPartnerName.trim(),
        subtitle: newPartnerSubtitle.trim() || undefined,
        whatsapp: newPartnerWhatsapp.trim() || undefined,
        url: newPartnerUrl.trim() || undefined,
        contractStartDate: newPartnerStart || undefined,
        contractEndDate: newPartnerEnd || undefined,
        partnerPlan: newPartnerPlan,
        partnerPriceCdf: newPartnerPriceCdf,
        logoDataUrl: newPartnerLogo || undefined,
      });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      setNewPartnerName('');
      setNewPartnerSubtitle('');
      setNewPartnerWhatsapp('');
      setNewPartnerUrl('');
      setNewPartnerLogo('');
      notifySuccess(tx(lang, `Partenaire « ${res.partner.name} » · Publié avec succès - ${formatHeureCongo()}`, `Moninga « ${res.partner.name} » · Abimi - ${formatHeureCongo()}`, `Partner "${res.partner.name}" · Published - ${formatHeureCongo()}`, `Mshirika "${res.partner.name}" - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Ajout partenaire impossible pour le moment.', 'Kobakisa moninga eboyami.', 'Partner creation failed.', 'Hitilafu ya kuongeza mshirika.'));
    } finally {
      setSavingPartner(false);
    }
  };

  const handleUpdatePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartner) return;
    setSavingPartner(true);
    setActionError(null);
    try {
      const res = await api.adminUpdatePartner(editingPartner.id, {
        name: editingPartner.name.trim(),
        subtitle: editingPartner.subtitle?.trim() || undefined,
        whatsapp: editingPartner.whatsapp?.trim() || undefined,
        url: editingPartner.url?.trim() || undefined,
        status: editingPartner.status,
        active: editingPartner.active,
        contractStartDate: editingPartner.contractStartDate || undefined,
        contractEndDate: editingPartner.contractEndDate || undefined,
        partnerPlan: editingPartner.partnerPlan || 'MONTH_150K',
        partnerPriceCdf: editingPartner.partnerPriceCdf,
        logoDataUrl: editingPartner.logoDataUrl || undefined,
      });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      setEditingPartner(null);
      notifySuccess(tx(lang, `Partenaire mis à jour - ${formatHeureCongo()}`, `Moninga abongisami - ${formatHeureCongo()}`, `Partner updated - ${formatHeureCongo()}`, `Mshirika amesasishwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Mise à jour partenaire impossible.', 'Kobongola moninga eboyami.', 'Partner update failed.', 'Hitilafu ya kusasisha mshirika.'));
    } finally {
      setSavingPartner(false);
    }
  };

  const handleTogglePartnerPause = async (p: PartnerItem) => {
    setActionError(null);
    try {
      const currentlyActive = p.active && (p.status || 'ACTIF') === 'ACTIF';
      const nextStatus: PartnerStatus = currentlyActive ? 'EN_PAUSE' : 'ACTIF';
      const res = await api.adminUpdatePartner(p.id, { active: !currentlyActive, status: nextStatus });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      notifySuccess(tx(lang, `Partenaire « ${p.name} » (${nextStatus}) - ${formatHeureCongo()}`, `Moninga « ${p.name} » (${nextStatus}) - ${formatHeureCongo()}`, `Partner "${p.name}" (${nextStatus}) - ${formatHeureCongo()}`, `Mshirika "${p.name}" (${nextStatus}) - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Changement de statut impossible.', 'Kobongola statut eboyami.', 'Partner status change failed.', 'Hitilafu ya kubadilisha hali.'));
    }
  };

  const handleReplacePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacePartnerTarget || !replaceName.trim()) return;
    setSavingPartner(true);
    setActionError(null);
    try {
      const res = await api.adminReplacePartner(replacePartnerTarget.id, {
        name: replaceName.trim(),
        subtitle: replaceSubtitle.trim() || undefined,
        whatsapp: replaceWhatsapp.trim() || undefined,
        url: replaceUrl.trim() || undefined,
        contractStartDate: replaceStart || undefined,
        contractEndDate: replaceEnd || undefined,
        logoDataUrl: replaceLogo || undefined,
      });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      setReplacePartnerTarget(null);
      setReplaceName('');
      setReplaceSubtitle('');
      setReplaceWhatsapp('');
      setReplaceUrl('');
      setReplaceLogo('');
      notifySuccess(tx(lang, `Partenaire remplacé - ${formatHeureCongo()}`, `Moninga akitisami - ${formatHeureCongo()}`, `Partner replaced - ${formatHeureCongo()}`, `Mshirika amebadilishwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Remplacement partenaire impossible.', 'Kokitisa moninga eboyami.', 'Partner replacement failed.', 'Hitilafu ya kubadilisha mshirika.'));
    } finally {
      setSavingPartner(false);
    }
  };

  const handleDeletePartner = async (p: PartnerItem) => {
    setActionError(null);
    try {
      await api.adminDeletePartner(p.id);
      await deletePartnerOnline(p.id).catch(() => null);
      notifySuccess(tx(lang, `Partenaire « ${p.name} » supprimé - ${formatHeureCongo()}`, `Moninga « ${p.name} » elongwami - ${formatHeureCongo()}`, `Partner "${p.name}" deleted - ${formatHeureCongo()}`, `Mshirika "${p.name}" amefutwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Suppression partenaire impossible.', 'Kolongola moninga eboyami.', 'Partner deletion failed.', 'Hitilafu ya kufuta mshirika.'));
    }
  };

  const handleProblemRequestAction = async (
    reqItem: ProblemRequest,
    action: 'ASSIGN' | 'RESOLVE' | 'REFUSE',
    assignedProviderId?: string,
    createQuote = false
  ) => {
    setActionNotice(null);
    try {
      const res = await api.adminProblemRequestAction(reqItem.id, {
        action,
        assignedProviderId,
        createQuote,
      });
      setActionNotice(
        createQuote && res.quote
          ? tx(lang, `Devis ${res.quote.quoteNumber} créé et envoyé pour ${reqItem.requestNumber}.`, `Devis ${res.quote.quoteNumber} esalami mpe etindami mpo na ${reqItem.requestNumber}.`, `Quote ${res.quote.quoteNumber} created and sent for ${reqItem.requestNumber}.`, `Makadirio ${res.quote.quoteNumber} yametumwa.`)
          : tx(lang, `Demande ${reqItem.requestNumber} mise à jour (${res.problemRequest.status}).`, `Bosɛngi ${reqItem.requestNumber} ebongisami (${res.problemRequest.status}).`, `Request ${reqItem.requestNumber} updated (${res.problemRequest.status}).`, `Ombi ${reqItem.requestNumber} limesasishwa.`)
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur action demande Photo Problème.', 'Libunga na bosɛngi Photo ya Likambo.', 'Error on Problem Photo request.', 'Hitilafu kwenye ombi la Picha.'));
    }
  };

  const handleConvertQuoteToInvoice = async (q: QuoteRequest) => {
    setActionNotice(null);
    try {
      const res = await api.adminConvertQuoteToInvoice(q.id);
      setActionNotice(tx(lang, `Devis ${q.quoteNumber || q.id} transformé en Facture ${res.invoice.invoiceNumber} en 1 clic !`, `Devis ${q.quoteNumber || q.id} ekómi Facture ${res.invoice.invoiceNumber} !`, `Quote ${q.quoteNumber || q.id} converted to Invoice ${res.invoice.invoiceNumber}!`, `Makadirio yamegeuzwa kuwa Ankara ${res.invoice.invoiceNumber}!`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur conversion devis en facture.', 'Libunga na kobongola devis na facture.', 'Error converting quote to invoice.', 'Hitilafu ya kugeuza makadirio.'));
    }
  };

  const handleUpdateMaterialOrderStatus = async (order: MaterialOrder, status: MaterialOrderStatus) => {
    try {
      await api.adminUpdateMaterialOrderStatus(order.id, status);
      setActionNotice(tx(lang, `Commande ${order.orderNumber || order.id} passée au statut ${status}.`, `Komande ${order.orderNumber || order.id} ekómi ${status}.`, `Order ${order.orderNumber || order.id} updated to ${status}.`, `Agizo ${order.orderNumber || order.id} ni ${status}.`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur mise à jour commande.', 'Libunga na kobongisa komande.', 'Order update error.', 'Hitilafu ya kusasisha agizo.'));
    }
  };

  const handleCreateMachinery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachName.trim() || !Number(newMachDayPrice)) return;
    setCreatingMach(true);
    try {
      await api.adminCreateMachinery({
        name: newMachName.trim(),
        category: newMachCategory,
        pricePerDayCdf: Number(newMachDayPrice),
        pricePerHourCdf: Number(newMachHourPrice) || Math.round(Number(newMachDayPrice) / 8),
        province: newMachProvince,
        commune: newMachCommune,
        operatorIncluded: newMachOperator,
        description: newMachDesc.trim() || undefined,
        photoDataUrl: newMachPhoto || undefined,
      });
      setNewMachName('');
      setNewMachDayPrice('');
      setNewMachHourPrice('');
      setNewMachDesc('');
      setNewMachPhoto('');
      setActionNotice(tx(lang, 'Engin BTP ajouté à la flotte NAYOPRO.', 'Engin BTP ebakisami na flotte NAYOPRO.', 'BTP equipment added to NAYOPRO fleet.', 'Mtambo umeongezwa kwenye kundi.'));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur ajout engin.', 'Libunga na kobakisa engin.', 'Error adding equipment.', 'Hitilafu ya kuongeza mtambo.'));
    } finally {
      setCreatingMach(false);
    }
  };

  const handleRentMachinerySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rentTargetMach) return;
    setRentError(null);
    setRentBusy(true);
    try {
      const res = await api.adminRentMachinery(rentTargetMach.id, {
        startDate: rentStartDate,
        endDate: rentEndDate,
        clientName: rentClientName.trim(),
        clientPhone: rentClientPhone.trim(),
        province: rentProvince,
        commune: rentCommune,
        notes: rentNotes.trim() || undefined,
      });
      setRentTargetMach(null);
      setRentClientName('');
      setRentClientPhone('');
      setRentNotes('');
      setActionNotice(tx(lang, `Location ${res.rental.rentalNumber} enregistrée pour ${res.machinery.name}.`, `Location ${res.rental.rentalNumber} ekomami mpo na ${res.machinery.name}.`, `Rental ${res.rental.rentalNumber} recorded for ${res.machinery.name}.`, `Ukodishaji ${res.rental.rentalNumber} umehifadhiwa.`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setRentError(err instanceof Error ? err.message : tx(lang, 'Erreur réservation engin.', 'Libunga na kosomba engin.', 'Equipment booking error.', 'Hitilafu ya kuhifadhi mtambo.'));
    } finally {
      setRentBusy(false);
    }
  };

  const handleReturnRental = async (rentalId: string) => {
    try {
      await api.adminReturnMachineryRental(rentalId);
      setActionNotice(tx(lang, 'Engin marqué rendu et remis DISPO immédiatement.', 'Engin ezongi mpe ekómi DISPO sikoyo.', 'Equipment marked returned and set AVAILABLE immediately.', 'Mtambo umerudishwa na uko tayari.'));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur retour engin.', 'Libunga na kozongisa engin.', 'Equipment return error.', 'Hitilafu ya kurudisha mtambo.'));
    }
  };


  const handleDownloadPosterPng = (dataUrl: string, filename = `affiche-nayopro-${posterFormat}.png`) => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleSavePoster = async () => {
    setPosterBusy(true);
    try {
      await api.adminCreatePoster({
        template: posterTemplate,
        format: posterFormat,
        title: posterTitle.trim() || POSTER_TEMPLATES[posterTemplate].label,
        subtitle: posterSubtitle.trim() || POSTER_TEMPLATES[posterTemplate].defaultSubtitle,
        priceLabel: posterPriceLabel.trim() || undefined,
        whatsapp: posterWhatsapp.trim() || settingsForm.supportWhatsapp || '+243 821 338 794',
        matricule: posterMatricule.trim() || undefined,
        photoDataUrl: posterPhotoDataUrl || undefined,
        previewDataUrl: posterPreviewUrl || undefined,
      });
      setActionNotice(tx(lang, 'Affiche HD sauvegardée dans la galerie officielle NAYOPRO !', 'Affiche HD ebombami na galerie officielle NAYOPRO !', 'HD Poster saved in official NAYOPRO gallery!', 'Bango la HD limehifadhiwa!'));
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur sauvegarde affiche.', 'Libunga na kobomba affiche.', 'Error saving poster.', 'Hitilafu ya kuhifadhi bango.'));
    } finally {
      setPosterBusy(false);
    }
  };

  const handleSaveCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credCurrentPass) {
      setActionNotice('Entrez le mot de passe actuel pour modifier les identifiants Fondateur.');
      return;
    }
    const cleanWhatsapp = credNewWhatsapp.trim();
    if (cleanWhatsapp && cleanWhatsapp.replace(/\D/g, '').length < 8) {
      setActionNotice('Numéro WhatsApp du Fondateur invalide (minimum 8 chiffres).');
      return;
    }
    if (
      credNewPass &&
      (credNewPass.length < 12 ||
        !/[a-z]/.test(credNewPass) ||
        !/[A-Z]/.test(credNewPass) ||
        !/\d/.test(credNewPass) ||
        !/[^A-Za-z0-9]/.test(credNewPass))
    ) {
      setActionNotice('Le nouveau mot de passe Admin doit contenir au moins 12 caractères (majuscule, minuscule, chiffre et caractère spécial).');
      return;
    }
    setSavingCreds(true);
    try {
      const res = await api.adminUpdateCredentials({
        currentPassword: credCurrentPass,
        newWhatsapp: cleanWhatsapp || undefined,
        newPassword: credNewPass || undefined,
      });
      setActionNotice(res.message);
      setCredCurrentPass('');
      setCredNewPass('');
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : 'Erreur mise à jour identifiants.');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleCreateQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuoteProviderId || !newQuoteService.trim()) return;
    try {
      await api.adminCreateQuote({
        clientId: newQuoteClientId || undefined,
        providerId: newQuoteProviderId,
        service: newQuoteService.trim(),
        details: newQuoteDesc.trim() || newQuoteService.trim(),
        budgetCdf: newQuoteAmount.trim() || 'À discuter',
      });
      setShowCreateQuote(false);
      setNewQuoteService('');
      setNewQuoteAmount('');
      setNewQuoteDesc('');
      setActionNotice(tx(lang, 'Devis NAYO-DEV créé par l’Administrateur.', 'Devis NAYO-DEV esalami na Administrateur.', 'NAYO-DEV quote created by Administrator.', 'Makadirio NAYO-DEV yameundwa.'));
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur création devis.', 'Libunga na kosala devis.', 'Quote creation error.', 'Hitilafu ya kuunda makadirio.'));
    }
  };

  const handleCreateInvoiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvProviderId || !newInvService.trim() || !Number(newInvAmount)) return;
    const qty = Math.max(1, Number(newInvQty) || 1);
    const unitOrTotal = Number(newInvAmount);
    try {
      await api.adminCreateInvoice({
        clientId: newInvClientId || undefined,
        providerId: newInvProviderId,
        service: newInvService.trim(),
        quantity: qty,
        unitPriceCdf: Math.round(unitOrTotal / qty),
        amountCdf: unitOrTotal,
        paymentMethod: newInvMode,
      });
      setShowCreateInvoice(false);
      setNewInvService('');
      setNewInvQty('1');
      setNewInvAmount('');
      setActionNotice(tx(lang, 'Facture NAYO-FAC créée (TVA non applicable).', 'Facture NAYO-FAC esalami (TVA ezali te).', 'NAYO-FAC invoice created (VAT not applicable).', 'Ankara NAYO-FAC imeundwa.'));
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur création facture.', 'Libunga na kosala facture.', 'Invoice creation error.', 'Hitilafu ya kuunda ankara.'));
    }
  };

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('dept-add', async () => {
      const res = await api.adminAddDepartment({
        name: newDeptName,
        description: newDeptDesc,
        services: newDeptServices,
        priority: newDeptPriority,
        basePriceCdf: Number(newDeptPrice) || undefined,
        province: newDeptProvince || undefined,
        commune: newDeptCommune || undefined,
        photoDataUrl: newDeptPhoto || undefined,
      });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setNewDeptName('');
      setNewDeptDesc('');
      setNewDeptServices('');
      setNewDeptPrice('');
      setNewDeptPhoto('');
      setActionNotice(tx(lang, 'Départements & Services : élément ajouté et sauvegardé.', 'Départements & Services : eloko ebakisami mpe ebombami.', 'Departments & Services: item added and saved.', 'Idara na Huduma: kipengee kimeongezwa.'));
      loadOverview();
      onDataChanged();
    });
  };

  const handleSaveEditDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDept) return;
    await runLocked('dept-edit', async () => {
      const res = await api.adminUpdateDepartment(editingDept.id, {
        name: editingDept.name,
        description: editingDept.description,
        services: editingDept.services,
        priority: editingDept.priority,
        basePriceCdf: Number(editingDept.basePriceCdf) || 0,
        province: editingDept.province,
        commune: editingDept.commune,
        photoDataUrl: editingDept.photoDataUrl || undefined,
      });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setEditingDept(null);
      setActionNotice(tx(lang, 'Départements & Services : élément mis à jour et sauvegardé.', 'Départements & Services : eloko ebongisami mpe ebombami.', 'Departments & Services: item updated and saved.', 'Idara na Huduma: kipengee kimesasishwa.'));
      loadOverview();
      onDataChanged();
    });
  };

  const handleAddServiceToDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !newServiceInput.trim()) return;
    await runLocked('dept-add-srv', async () => {
      const dept = data.departments.find((d) => d.id === serviceDeptTargetId);
      if (!dept) return;
      const updated = Array.from(new Set([...dept.services, newServiceInput.trim()]));
      const res = await api.adminUpdateDepartment(dept.id, { services: updated.join(', ') });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setNewServiceInput('');
      setActionNotice(tx(lang, `Service « ${newServiceInput.trim()} » ajouté à ${dept.name}.`, `Mosala « ${newServiceInput.trim()} » ebakisami na ${dept.name}.`, `Service "${newServiceInput.trim()}" added to ${dept.name}.`, `Huduma "${newServiceInput.trim()}" imeongezwa.`));
      loadOverview();
      onDataChanged();
    });
  };

  const handleRemoveServiceFromDept = async (dept: DepartmentItem, srv: string) => {
    await runLocked(`dept-rm-srv-${dept.id}-${srv}`, async () => {
      const updated = dept.services.filter((s) => s !== srv);
      const res = await api.adminUpdateDepartment(dept.id, { services: updated.join(', ') });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setActionNotice(tx(lang, `Service « ${srv} » retiré de ${dept.name}.`, `Mosala « ${srv} » elongwami na ${dept.name}.`, `Service "${srv}" removed from ${dept.name}.`, `Huduma "${srv}" imeondolewa.`));
      loadOverview();
      onDataChanged();
    });
  };

  const handleOpenEditMember = (user: UserAccount, prov?: ExpertProfile | null) => {
    setEditingMember({
      userId: user.id,
      providerId: prov?.id,
      name: prov?.name || user.name || '',
      phone: user.phone || prov?.phone || '',
      email: user.email || prov?.email || '',
      accountCategory: prov?.accountCategory || (user.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'EXPERT'),
      profession: prov?.profession || '',
      departmentId: prov?.departmentId || data?.departments[0]?.id || 'dept-01',
      province: prov?.province || user.province || 'Kinshasa',
      commune: prov?.commune || user.commune || 'Gombe',
      quartier: prov?.quartier || user.quartier || '',
      avenue: user.avenue || '',
      parcelNumber: user.parcelNumber || '',
      priceCdf: prov?.priceCdf != null ? String(prov.priceCdf) : '',
      priceLabel: prov?.priceLabel || '',
      description: prov?.description || user.cvSummary || '',
      avatarDataUrl: prov?.avatarDataUrl || prov?.photoUrl || user.avatarDataUrl || '',
      verificationVideoDataUrl: prov?.verificationVideoDataUrl || '',
      verified: Boolean(prov?.verified),
      subscriptionStatus: prov?.subscriptionStatus || user.jobStatus || 'ACTIF',
      suspended: Boolean(user.suspended),
    });
  };

  const handleUploadMemberMedia = async (file: File | null, kind: 'PHOTO' | 'VIDEO') => {
    if (!file || !editingMember) return;
    setActionError(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
    } else {
      const check = validateVideoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
      const dur = await probeVideoDuration(file).catch(() => 15);
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setActionError(`Vidéo trop longue (${dur}s, max 5 min).`);
        return;
      }
    }
    setMemberUploading(true);
    setMemberUploadProgress(0);
    setMemberUploadLabel(`Préparation ${file.name}...`);
    try {
      const source = kind === 'PHOTO' ? await compressPhotoForBillboard(file) : file;
      const uploadedUrl = await uploadBillboardMediaToStorage(source, {
        onStatusNotice: (notice) => setMemberUploadLabel(notice),
        onProgress: (pct) => {
          setMemberUploadProgress(pct);
          setMemberUploadLabel(`${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} : ${pct}%`);
        },
      });
      setEditingMember((prev) =>
        prev
          ? {
              ...prev,
              ...(kind === 'PHOTO' ? { avatarDataUrl: uploadedUrl } : { verificationVideoDataUrl: uploadedUrl }),
            }
          : prev
      );
      setActionNotice(tx(lang, `${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} chargée à 100%.`, `${kind === 'PHOTO' ? 'Fɔtɔ' : 'Video'} ekoti 100%.`, `${kind === 'PHOTO' ? 'Photo' : 'Video'} uploaded 100%.`, 'Imepakiwa 100%.'));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec envoi média.');
    } finally {
      setMemberUploading(false);
      setMemberUploadProgress(null);
      setMemberUploadLabel(null);
    }
  };

  const handleSaveMemberEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember || savingMemberEdit) return;
    setSavingMemberEdit(true);
    setActionError(null);
    try {
      const parsedPrice = editingMember.priceCdf.trim() ? Number(editingMember.priceCdf) : null;
      const res = await api.adminUpdateUser(editingMember.userId, {
        name: editingMember.name.trim(),
        phone: editingMember.phone.trim(),
        email: editingMember.email.trim(),
        province: editingMember.province.trim() || 'Kinshasa',
        commune: editingMember.commune.trim() || 'Gombe',
        quartier: editingMember.quartier.trim(),
        avenue: editingMember.avenue.trim(),
        parcelNumber: editingMember.parcelNumber.trim(),
        avatarDataUrl: editingMember.avatarDataUrl || undefined,
        suspended: editingMember.suspended,
        accountCategory: editingMember.accountCategory,
        profession: editingMember.profession.trim() || undefined,
        departmentId: editingMember.departmentId || undefined,
        priceCdf: parsedPrice !== null && Number.isFinite(parsedPrice) && parsedPrice > 0 ? Math.round(parsedPrice) : null,
        priceLabel: editingMember.priceLabel.trim() || undefined,
        description: editingMember.description.trim() || undefined,
        verificationVideoDataUrl: editingMember.verificationVideoDataUrl || undefined,
        verified: editingMember.verified,
        subscriptionStatus: editingMember.subscriptionStatus,
      });
      if (res.provider) {
        await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
      }
      if (dossierModal && dossierModal.user.id === editingMember.userId) {
        setDossierModal({
          ...dossierModal,
          user: res.user,
          provider: res.provider,
        });
      }
      setEditingMember(null);
      notifySuccess(tx(lang, `Compte ${res.user.name} modifié et sauvegardé.`, `Compte ${res.user.name} ebongisami mpe ebombami.`, `Account ${res.user.name} updated.`, `Akaunti ${res.user.name} imesasishwa.`));
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur modification compte.', 'Libunga na kobongola compte.', 'Account update error.', 'Hitilafu ya kubadilisha akaunti.'));
    } finally {
      setSavingMemberEdit(false);
    }
  };

  const handleUploadMaterialMedia = async (
    file: File | null,
    kind: 'PHOTO' | 'VIDEO',
    target: 'CREATE' | 'EDIT'
  ) => {
    if (!file) return;
    setActionError(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
    } else {
      const check = validateVideoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
      const dur = await probeVideoDuration(file).catch(() => 15);
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setActionError(`Vidéo trop longue (${dur}s, max 5 min).`);
        return;
      }
    }
    setMatUploading(true);
    setMatUploadProgress(0);
    setMatUploadLabel(`Envoi ${file.name}...`);
    try {
      const source = kind === 'PHOTO' ? await compressPhotoForBillboard(file) : file;
      const uploadedUrl = await uploadBillboardMediaToStorage(source, {
        onStatusNotice: (notice) => setMatUploadLabel(notice),
        onProgress: (pct) => {
          setMatUploadProgress(pct);
          setMatUploadLabel(`${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} produit : ${pct}%`);
        },
      });
      if (target === 'CREATE') {
        if (kind === 'PHOTO') setNewMatPhoto(uploadedUrl);
        else setNewMatVideo(uploadedUrl);
      } else {
        setEditingMat((prev) =>
          prev
            ? {
                ...prev,
                ...(kind === 'PHOTO'
                  ? { photoUrl: uploadedUrl, photoDataUrl: uploadedUrl }
                  : { videoUrl: uploadedUrl, videoDataUrl: uploadedUrl }),
              }
            : prev
        );
      }
      setActionNotice(tx(lang, `${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} produit prête ✓`, `${kind === 'PHOTO' ? 'Fɔtɔ' : 'Video'} ya eloko ezali tayari ✓`, `Product ${kind.toLowerCase()} ready ✓`, 'Faili la bidhaa tayari ✓'));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec envoi média produit.');
    } finally {
      setMatUploading(false);
      setMatUploadProgress(null);
      setMatUploadLabel(null);
    }
  };

  const handleCreateMaterialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMatName.trim() || !Number(newMatPrice)) return;
    setActionError(null);
    try {
      const res = await api.adminCreateMaterial({
        name: newMatName.trim(),
        priceCdf: Number(newMatPrice),
        unit: newMatUnit.trim() || 'Unité',
        supplier: newMatSupplier.trim() || 'NAYOPRO Marché',
        sellerPhone: newMatPhone.trim() || undefined,
        province: newMatProvince,
        commune: newMatCommune,
        category: newMatCategory,
        description: newMatDesc.trim() || undefined,
        photoUrl: newMatPhoto || undefined,
        photoDataUrl: newMatPhoto || undefined,
        videoUrl: newMatVideo || undefined,
        inStock: true,
      });
      await publishMaterialOnline(res.material, { requireGoogleAuth: false }).catch(() => {});
      setNewMatName('');
      setNewMatPrice('');
      setNewMatDesc('');
      setNewMatPhoto('');
      setNewMatVideo('');
      notifySuccess(tx(lang, `Produit ajouté · Publié sur le Marché - ${formatHeureCongo()}`, `Eloko ebakisami · Ebimi na Zando - ${formatHeureCongo()}`, `Product added · Published - ${formatHeureCongo()}`, `Bidhaa imeongezwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur ajout produit.', 'Libunga kobakisa eloko.', 'Product addition failed.', 'Hitilafu ya kuongeza bidhaa.'));
    }
  };

  const handleSaveEditMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMat) return;
    setActionError(null);
    try {
      const res = await api.adminUpdateMaterial(editingMat.id, {
        name: editingMat.name,
        category: editingMat.category,
        priceCdf: editingMat.priceCdf,
        unit: editingMat.unit,
        supplier: editingMat.supplier,
        sellerPhone: editingMat.sellerPhone || editingMat.whatsapp || undefined,
        province: editingMat.province,
        commune: editingMat.commune,
        stockCommune: editingMat.stockCommune || editingMat.commune,
        description: editingMat.description,
        inStock: editingMat.inStock,
        photoUrl: editingMat.photoUrl || editingMat.photoDataUrl || '',
        photoDataUrl: editingMat.photoDataUrl || editingMat.photoUrl || '',
        videoUrl: editingMat.videoUrl || editingMat.videoDataUrl || '',
      });
      await publishMaterialOnline(res.material, { requireGoogleAuth: false }).catch(() => {});
      setEditingMat(null);
      notifySuccess(tx(lang, `Produit modifié et sauvegardé - ${formatHeureCongo()}`, `Eloko ebongisami mpe ebombami - ${formatHeureCongo()}`, `Product updated - ${formatHeureCongo()}`, `Bidhaa imesasishwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur modification produit.', 'Libunga kobongola eloko.', 'Product edit failed.', 'Hitilafu ya kuhariri bidhaa.'));
    }
  };

  const handleDeleteMaterial = async (matId: string) => {
    setActionError(null);
    try {
      await api.adminDeleteMaterial(matId);
      await deleteMaterialOnline(matId).catch(() => {});
      notifySuccess(tx(lang, `Produit supprimé - ${formatHeureCongo()}`, `Eloko elongwami - ${formatHeureCongo()}`, `Product deleted - ${formatHeureCongo()}`, `Bidhaa imefutwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur suppression produit.', 'Libunga kolongola eloko.', 'Product deletion failed.', 'Hitilafu ya kufuta bidhaa.'));
    }
  };

  const handleCreateEspaceAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEspaceTitle.trim() || newEspaceDesc.trim().length < 5) {
      setActionError('Titre et description (min 5 caractères) requis pour Espace NAYO.');
      return;
    }
    setActionError(null);
    try {
      await api.adminCreateEspacePost({
        type: newEspaceType,
        title: newEspaceTitle.trim(),
        description: newEspaceDesc.trim(),
        province: newEspaceProvince,
        commune: newEspaceCommune,
        priceCdf: newEspacePriceCdf ? Number(newEspacePriceCdf) : null,
        photoDataUrl: newEspacePhotoUrl || undefined,
        videoUrl: newEspaceVideoUrl || undefined,
        pinned: true,
      });
      setNewEspaceTitle('');
      setNewEspaceDesc('');
      setNewEspacePriceCdf('');
      setNewEspacePhotoUrl('');
      setNewEspaceVideoUrl('');
      setNewEspaceOpen(false);
      notifySuccess('Publication Espace NAYO créée et épinglée.');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur création publication Espace NAYO.');
    }
  };

  const handleSaveEditEspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEspacePost) return;
    setActionError(null);
    try {
      await api.adminModerateEspace(editingEspacePost.id, 'edit', {
        type: editingEspacePost.type,
        title: editingEspacePost.title.trim(),
        description: editingEspacePost.description.trim(),
        province: editingEspacePost.province.trim(),
        commune: editingEspacePost.commune.trim(),
        priceCdf: editingEspacePost.priceCdf.trim() ? Number(editingEspacePost.priceCdf) : null,
        photoDataUrl: editingEspacePost.photoDataUrl,
        videoUrl: editingEspacePost.videoUrl,
      });
      setEditingEspacePost(null);
      notifySuccess('Publication Espace NAYO modifiée.');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur modification publication Espace NAYO.');
    }
  };

  const handleEspaceMediaUpload = async (
    file: File | null,
    kind: 'PHOTO' | 'VIDEO',
    target: 'CREATE' | 'EDIT'
  ) => {
    if (!file) return;
    setActionError(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
    } else {
      const check = validateVideoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
      const dur = await probeVideoDuration(file).catch(() => 15);
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setActionError(`Vidéo trop longue (${dur}s, max 5 min).`);
        return;
      }
    }
    setEspaceUploading(true);
    setEspaceUploadProgress(0);
    try {
      const source = kind === 'PHOTO' ? await compressPhotoForBillboard(file) : file;
      const uploadedUrl = await uploadBillboardMediaToStorage(source, {
        onProgress: (pct) => setEspaceUploadProgress(pct),
      });
      if (target === 'CREATE') {
        if (kind === 'PHOTO') setNewEspacePhotoUrl(uploadedUrl);
        else setNewEspaceVideoUrl(uploadedUrl);
      } else {
        setEditingEspacePost((prev) =>
          prev
            ? {
                ...prev,
                ...(kind === 'PHOTO' ? { photoDataUrl: uploadedUrl } : { videoUrl: uploadedUrl }),
              }
            : prev
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec envoi média Espace NAYO.');
    } finally {
      setEspaceUploading(false);
      setEspaceUploadProgress(null);
    }
  };

  const handleSyncAllToFirebase = async () => {
    if (!data) return;
    setSyncingFirestore(true);
    setActionError(null);
    setActionNotice(null);
    try {
      const summary = await syncFullCatalogToFirestore({
        billboardAds: data.billboardAds,
        partners: data.partners || [],
        providers: data.providers,
        materials: data.materials,
        users: data.users,
        quotes: data.quotes,
        sosAlerts: data.sosAlerts,
        jobApplications: data.applications,
      });
      await saveRuntimeConfigOnline(
        { version_site: APP_SITE_VERSION, temps_veille_secondes: DEFAULT_VEILLE_SECONDS },
        { requireGoogleAuth: false }
      ).catch(() => {});
      await loadFirestoreAdminData(false);
      notifySuccess(
        tx(
          lang,
          `Publié sur Firebase pour tout le monde - ${formatHeureCongo()} (${summary.adsCount} campagnes, ${summary.partnersCount} partenaires, ${summary.providersCount} experts, ${summary.materialsCount} produits)`,
          `Ebimi na Firebase mpo na bato nyonso - ${formatHeureCongo()} (${summary.adsCount} pubs, ${summary.partnersCount} partenaires, ${summary.providersCount} experts, ${summary.materialsCount} biloko)`,
          `Published on Firebase for everyone - ${formatHeureCongo()} (${summary.adsCount} campaigns, ${summary.partnersCount} partners, ${summary.providersCount} experts, ${summary.materialsCount} products)`,
          `Imechapishwa Firebase - ${formatHeureCongo()}`
        )
      );
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur Firebase : synchronisation complète échouée.', 'Libunga Firebase : synchronisation elongi te.', 'Firebase error: full sync failed.', 'Hitilafu ya usawazishaji.'));
    } finally {
      setSyncingFirestore(false);
    }
  };

  const handleVerifyClientMode = async () => {
    setVerifyingClient(true);
    setActionError(null);
    try {
      const report = await verifyClientModeFromServer();
      setClientVerifyReport(report);
      notifySuccess(
        tx(
          lang,
          `Vérification mode Client réussie (${report.checkedAtHeure}) : ${report.ads.length} campagnes actives, ${report.partners.length} partenaires, ${report.products.length} produits, ${report.featuredExperts.length} experts vedettes, ${report.companies.length} entreprises.`,
          `Kotala mode Client elongi (${report.checkedAtHeure}) : ${report.ads.length} pubs, ${report.partners.length} partenaires, ${report.products.length} biloko, ${report.featuredExperts.length} experts, ${report.companies.length} ba entreprises.`,
          `Client mode check succeeded (${report.checkedAtHeure}): ${report.ads.length} active campaigns, ${report.partners.length} partners, ${report.products.length} products, ${report.featuredExperts.length} featured experts, ${report.companies.length} companies.`,
          `Ukaguzi wa hali ya mteja umefanikiwa (${report.checkedAtHeure}).`
        )
      );
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur lecture Firestore en mode Client.', 'Libunga na kotanga Firestore lokola Client.', 'Error reading Firestore in Client mode.', 'Hitilafu ya kusoma Firestore.'));
    } finally {
      setVerifyingClient(false);
    }
  };

  const handleQueryNayoReport = async (e?: React.FormEvent, customQ?: string) => {
    if (e) e.preventDefault();
    const q = (customQ ?? reportQuestion).trim();
    if (!q) return;
    setReportLoading(true);
    try {
      const res = await api.queryNayoDailyReport(q, lang);
      setDailyReport(res.report);
    } finally {
      setReportLoading(false);
    }
  };

  const handleMissingServiceDecision = async (missingId: string, approve: boolean) => {
    const deptId = selectedMissingDeptId[missingId] || data?.departments[0]?.id || 'dept-01';
    const res = await api.addMissingServiceFromReport({ missingId, approve, departmentId: deptId, lang });
    setDailyReport(res.report);
    setActionNotice(approve ? tx(lang, 'Service manquant ajouté au catalogue.', 'Mosala ebakisami na catalogue.', 'Missing service added to catalog.', 'Huduma imeongezwa.') : tx(lang, 'Demande ignorée.', 'Bosɛngi eboyami.', 'Request ignored.', 'Ombi limepuuzwa.'));
    loadOverview();
    onDataChanged();
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = broadcastInput.trim();
    if (!msg) return;
    await runLocked('admin-broadcast', async () => {
      setBroadcasting(true);
      setActionNotice(null);
      try {
        const srvRes = await api.adminCreateBroadcast(msg).catch(() => null);
        await saveBroadcastMessageOnline(msg).catch(() => null);
        const fsList = await fetchBroadcastsOnline().catch(() => [] as BroadcastMessageRecord[]);
        const merged = new Map<string, BroadcastMessageRecord>();
        for (const item of [...(srvRes?.broadcasts || []), ...fsList]) {
          if (item && item.message) merged.set(item.id, item);
        }
        setBroadcastsList(
          Array.from(merged.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        );
        setBroadcastInput('');
        notifySuccess(tx(lang, 'Message diffusé à tout le monde (visible dans tous les comptes et sur Firebase) !', 'Sango etindami na bato nyonso (na ba comptes nyonso mpe Firebase) !', 'Message broadcast to everyone (visible in all accounts and Firebase)!', 'Ujumbe umetumwa kwa wote!'));
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur diffusion message.', 'Libunga na kotinda sango.', 'Error broadcasting message.', 'Hitilafu ya kutuma ujumbe.'));
      } finally {
        setBroadcasting(false);
      }
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-settings', async () => {
      setSavingSettings(true);
      try {
        const res = await api.adminUpdateSiteSettings(settingsForm);
        setSettingsForm(res.siteSettings);
        await saveSiteSettingsOnline(res.siteSettings, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
        await saveRuntimeConfigOnline(
          { version_site: APP_SITE_VERSION, temps_veille_secondes: DEFAULT_VEILLE_SECONDS },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => {});
        setActionNotice(
          tx(
            lang,
            'Paramètres du site enregistrés dans Firebase et appliqués partout !',
            'Mabongisi ya site ebombami na Firebase mpe esali bisika nyonso !',
            'Site settings saved to Firebase and applied everywhere!',
            'Mipangilio ya tovuti imehifadhiwa kwenye Firebase!'
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde paramètres.', 'Libunga na kobomba mabongisi.', 'Error saving settings.', 'Hitilafu ya kuhifadhi mipangilio.')
        );
      } finally {
        setSavingSettings(false);
      }
    });
  };

  const handleSaveAppSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-app-settings', async () => {
      setSavingAppSettings(true);
      try {
        const maxPriceFilter = Math.round(Number(maxPriceFilterInput));
        const tauxUSD = Math.round(Number(usdRateInput));
        const tauxEUR = Math.round(Number(eurRateInput));
        if (!Number.isFinite(maxPriceFilter) || maxPriceFilter <= 0) {
          throw new Error(
            tx(
              lang,
              'Veuillez saisir un montant max valide (en CDF) pour le bouton filtre.',
              'Koma motango ya solo (na CDF) mpo na bouton ya filtre.',
              'Please enter a valid maximum amount (in CDF) for the filter button.',
              'Tafadhali weka kiasi halali (kwa CDF) kwa kitufe cha kichujio.'
            )
          );
        }
        if (!Number.isFinite(tauxUSD) || tauxUSD <= 0 || !Number.isFinite(tauxEUR) || tauxEUR <= 0) {
          throw new Error(
            tx(
              lang,
              'Veuillez saisir des taux USD et EUR valides (> 0).',
              'Koma taux ya solo mpo na USD mpe EUR (> 0).',
              'Please enter valid USD and EUR rates (> 0).',
              'Tafadhali weka viwango halali vya USD na EUR (> 0).'
            )
          );
        }
        const saved = await saveAppSettingsDocOnline(
          { maxPriceFilter, tauxUSD, tauxEUR },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => ({ maxPriceFilter, tauxUSD, tauxEUR } as AppSettingsConfig));
        await api.adminUpdateExchangeRates(tauxUSD, tauxEUR).catch(() => {});
        onAppSettingsUpdated?.(saved);
        setActionNotice(
          tx(
            lang,
            `Enregistré : Moins de ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF !`,
            `Ebombami : Na nse ya ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF !`,
            `Saved: Under ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF!`,
            `Imehifadhiwa: Chini ya ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF!`
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde paramètres filtre & taux.', 'Libunga na kobomba filtre mpe taux.', 'Error saving filter & exchange rates.', 'Hitilafu ya kuhifadhi kichujio na viwango.')
        );
      } finally {
        setSavingAppSettings(false);
      }
    });
  };

  const handleSaveLanguageSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enabledLanguagesInput.length === 0) {
      setActionNotice(siteTr.admin_lang_min_one_error);
      return;
    }
    const safeDefault: SiteLanguage = enabledLanguagesInput.includes(defaultLanguageInput)
      ? defaultLanguageInput
      : enabledLanguagesInput[0];
    await runLocked('admin-save-lang-settings', async () => {
      setSavingLanguageSettings(true);
      try {
        const saved = await saveAppSettingsDocOnline(
          {
            defaultLanguage: safeDefault,
            enabledLanguages: enabledLanguagesInput,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        );
        syncAdminLanguageConfig(saved.defaultLanguage, saved.enabledLanguages);
        onAppSettingsUpdated?.(saved);
        notifySuccess(
          formatTranslation(siteTr.admin_lang_saved_notice, {
            def: (saved.defaultLanguage || safeDefault).toUpperCase(),
            list: (saved.enabledLanguages || enabledLanguagesInput).map((c) => c.toUpperCase()).join(', '),
          })
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur sauvegarde langues.', 'Libunga na kobomba nkota.', 'Error saving languages.', 'Hitilafu ya kuhifadhi lugha.'));
      } finally {
        setSavingLanguageSettings(false);
      }
    });
  };

  const handlePublishPriorityPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-priority-photo', async () => {
      setSavingPriorityPhoto(true);
      try {
        const saved = await saveAppSettingsDocOnline(
          {
            priorityPhotoUrl: priorityPhotoInput.trim(),
            priorityTitle: priorityTitleInput.trim(),
            priorityLink: priorityLinkInput.trim(),
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        );
        onAppSettingsUpdated?.(saved);
        notifySuccess(
          saved.priorityPhotoUrl
            ? tx(lang, `Photo Prioritaire publiée — reste active jusqu'à remplacement !`, `Photo ya Liboso ebimi — ekotikala tii okobongola yango !`, `Priority Photo published — stays active until replaced!`, `Picha Kuu imechapishwa!`)
            : tx(lang, `Photo Prioritaire réinitialisée.`, `Photo ya Liboso elongwami.`, `Priority Photo cleared.`, `Picha Kuu imeondolewa.`)
        );
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur publication Photo Prioritaire.', 'Libunga na kobimisa Photo ya Liboso.', 'Error publishing Priority Photo.', 'Hitilafu ya kuchapisha Picha Kuu.'));
      } finally {
        setSavingPriorityPhoto(false);
      }
    });
  };

  const handlePublishBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-publish-banner', async () => {
      setSavingBanner(true);
      try {
        const saved = await publishBannerOnline(
          {
            id: editingBannerId || undefined,
            title: bannerTitleInput,
            photoUrl: bannerPhotoInput,
            whatsappLink: bannerWhatsappInput,
            description: bannerDescInput,
            order: editingBannerId ? undefined : bannersList.length + 1,
            active: true,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        );
        setBannersList((prev) => {
          const idx = prev.findIndex((b) => b.id === saved.id);
          if (idx >= 0) return prev.map((b) => (b.id === saved.id ? saved : b));
          return [saved, ...prev];
        });
        setEditingBannerId(null);
        setBannerTitleInput('');
        setBannerPhotoInput('');
        setBannerWhatsappInput('');
        setBannerDescInput('');
        notifySuccess(tx(lang, `Panneau « ${saved.title} » publié !`, `Panneau « ${saved.title} » ebimi !`, `Billboard « ${saved.title} » published!`, `Bango « ${saved.title} » limechapishwa!`));
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur publication panneau publicitaire.', 'Libunga na kobimisa panneau pub.', 'Error publishing billboard panel.', 'Hitilafu ya kuchapisha bango.'));
      } finally {
        setSavingBanner(false);
      }
    });
  };

  const handleDeleteBanner = async (banner: BannerDocItem) => {
    await runLocked(`admin-del-banner-${banner.id}`, async () => {
      try {
        await deleteBannerOnline(banner.id).catch(() => null);
        setBannersList((prev) => prev.filter((b) => b.id !== banner.id));
        if (editingBannerId === banner.id) {
          setEditingBannerId(null);
          setBannerTitleInput('');
          setBannerPhotoInput('');
          setBannerWhatsappInput('');
          setBannerDescInput('');
        }
        notifySuccess(tx(lang, `Panneau « ${banner.title} » supprimé.`, `Panneau « ${banner.title} » elongwami.`, `Billboard « ${banner.title} » deleted.`, `Bango « ${banner.title} » limefutwa.`));
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur suppression panneau.', 'Libunga na kolongola panneau.', 'Error deleting panel.', 'Hitilafu ya kufuta bango.'));
      }
    });
  };

  const handlePublishSecCPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secCPartnerName.trim()) return;
    await runLocked('admin-publish-sec-c-partner', async () => {
      setSavingSecCPartner(true);
      try {
        const cleanName = secCPartnerName.trim();
        const waVal = secCPartnerWhatsapp.trim();
        const res = await api.adminCreatePartner({
          name: cleanName,
          whatsapp: waVal || undefined,
          url: waVal.startsWith('http') ? waVal : undefined,
          logoDataUrl: secCPartnerLogo.trim() || undefined,
        }).catch(() => null);
        const partnerObj: PartnerItem = res?.partner || {
          id: `partner_${Date.now()}`,
          name: cleanName,
          whatsapp: waVal || undefined,
          whatsappUrl: waVal.startsWith('http') ? waVal : undefined,
          logoDataUrl: secCPartnerLogo.trim() || undefined,
          active: true,
          status: 'ACTIF',
          order: partnersFirestoreList.length + 1,
          createdAt: new Date().toISOString(),
        };
        await publishPartnerOnline(partnerObj, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
        setPartnersFirestoreList((prev) => [partnerObj, ...prev.filter((p) => p.id !== partnerObj.id)]);
        setSecCPartnerName('');
        setSecCPartnerLogo('');
        setSecCPartnerWhatsapp('');
        notifySuccess(tx(lang, `Partenaire « ${partnerObj.name} » publié !`, `Moninga « ${partnerObj.name} » abimi !`, `Partner « ${partnerObj.name} » published!`, `Mshirika « ${partnerObj.name} » amechapishwa!`));
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur ajout partenaire.', 'Libunga na kobakisa moninga.', 'Error adding partner.', 'Hitilafu ya kuongeza mshirika.'));
      } finally {
        setSavingSecCPartner(false);
      }
    });
  };

  const handleDeleteSecCPartner = async (partner: PartnerItem) => {
    await runLocked(`admin-del-sec-c-partner-${partner.id}`, async () => {
      try {
        await api.adminDeletePartner(partner.id).catch(() => {});
        await deletePartnerOnline(partner.id).catch(() => null);
        setPartnersFirestoreList((prev) => prev.filter((p) => p.id !== partner.id));
        notifySuccess(tx(lang, `Partenaire « ${partner.name} » supprimé.`, `Moninga « ${partner.name} » elongwami.`, `Partner « ${partner.name} » deleted.`, `Mshirika « ${partner.name} » amefutwa.`));
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur suppression partenaire.', 'Libunga na kolongola moninga.', 'Error deleting partner.', 'Hitilafu ya kufuta mshirika.'));
      }
    });
  };

  const handleUpdateExchangeRates = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-rates', async () => {
      setSavingRates(true);
      try {
        const tauxUSD = Math.round(Number(usdRateInput));
        const tauxEUR = Math.round(Number(eurRateInput));
        const maxPriceFilter = Math.round(Number(maxPriceFilterInput)) || DEFAULT_MAX_PRICE_FILTER;
        await api.adminUpdateExchangeRates(tauxUSD, tauxEUR).catch(() => null);
        const saved = await saveAppSettingsDocOnline(
          { maxPriceFilter, tauxUSD, tauxEUR },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => ({ maxPriceFilter, tauxUSD, tauxEUR } as AppSettingsConfig));
        onAppSettingsUpdated?.(saved);
        setActionNotice(tx(lang, 'Taux de change enregistrés !', 'Taux ya mbongo ebombami !', 'Exchange rates saved!', 'Viwango vya kubadilisha fedha vimehifadhiwa!'));
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde taux.', 'Libunga na kobomba taux.', 'Error saving rates.', 'Hitilafu ya kuhifadhi viwango.')
        );
      } finally {
        setSavingRates(false);
      }
    });
  };

  const handleSavePricingAndRates = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-pricing-rates', async () => {
      setSavingPricingRates(true);
      setActionNotice(null);
      try {
        const cleanMatrix = sanitizeCategoryPricing(categoryPricingState);
        const priceExpertCdf = cleanMatrix.EXPERT.C;
        const priceVendeurCdf = cleanMatrix.VENDEUR.C;
        const priceFournisseurCdf = cleanMatrix.FOURNISSEUR.C;
        const priceEntrepriseCdf = cleanMatrix.ENTREPRISE.C;
        const tauxUSD = Math.max(100, Math.round(Number(usdRateInput) || 2300));
        const tauxEUR = Math.max(100, Math.round(Number(eurRateInput) || 2650));
        const activeMpesa = paymentNumbersList.find((n) => n.operator === 'M-Pesa' && n.enabled && n.phone.trim());
        const mpesaNumber = activeMpesa?.phone.trim() || mpesaNumberInput.trim() || '+243 82 13 38 794';
        const mpesaName = activeMpesa?.acceptedName.trim() || mpesaNameInput.trim() || 'GADI EZRA';
        const freeUntilJanuary = globalMsgEnabledInput;
        const maxPriceFilter = Math.round(Number(maxPriceFilterInput)) || DEFAULT_MAX_PRICE_FILTER;

        await api
          .adminUpdatePricingAndRates({
            categoryPricing: cleanMatrix,
            priceExpertCdf,
            priceVendeurCdf,
            priceFournisseurCdf,
            priceEntrepriseCdf,
            mpesaNumber,
            mpesaName,
            freeUntilJanuary,
            usdToCdf: tauxUSD,
            eurToCdf: tauxEUR,
          })
          .catch(() => {});

        await savePricingRatesOnline(
          {
            categoryPricing: cleanMatrix,
            usdToCdf: tauxUSD,
            eurToCdf: tauxEUR,
            freeUntilJanuary,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => null);

        await saveGlobalMessageOnline(
          {
            title: globalMsgTitleInput.trim() || "Période gratuite jusqu'en Janvier",
            subtitle: globalMsgSubtitleInput.trim() || "Inscription gratuite - Abonnement payant à partir de Janvier",
            enabled: globalMsgEnabledInput,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => null);

        const saved = await saveAppSettingsDocOnline(
          {
            maxPriceFilter,
            tauxUSD,
            tauxEUR,
            priceExpertCdf,
            priceVendeurCdf,
            priceFournisseurCdf,
            priceEntrepriseCdf,
            mpesaNumber,
            mpesaName,
            freeUntilJanuary,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => ({
          maxPriceFilter,
          tauxUSD,
          tauxEUR,
          priceExpertCdf,
          priceVendeurCdf,
          priceFournisseurCdf,
          priceEntrepriseCdf,
          mpesaNumber,
          mpesaName,
          freeUntilJanuary,
        } as AppSettingsConfig));
        onAppSettingsUpdated?.({
          ...saved,
          categoryPricing: cleanMatrix,
          paymentNumbers: paymentNumbersList,
        });
        notifySuccess(
          tx(
            lang,
            `[ PRIX + TAUX ] enregistrés (12 tarifs A/B/C + 1$=${tauxUSD} CDF · 1€=${tauxEUR} CDF) !`,
            `[ PRIX + TAUX ] ebombami (1$=${tauxUSD} CDF · 1€=${tauxEUR} CDF) !`,
            `[ PRICES + RATES ] saved (12 plans + $1=${tauxUSD} CDF · €1=${tauxEUR} CDF)!`
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde PRIX + TAUX.', 'Libunga na kobomba PRIX + TAUX.', 'Error saving PRICES + RATES.')
        );
      } finally {
        setSavingPricingRates(false);
      }
    });
  };

  const handleSavePaymentNumbers = async (nextList?: PaymentNumberEntry[]) => {
    const listToSave = sanitizePaymentNumbers(nextList ?? paymentNumbersList);
    await runLocked('admin-save-pay-numbers', async () => {
      setSavingPaymentNumbers(true);
      setActionNotice(null);
      try {
        await api.adminUpdatePaymentNumbers(listToSave).catch(() => {});
        const saved = await savePaymentNumbersOnline(listToSave, {
          requireGoogleAuth: isFirebaseAdminSignedIn(),
        }).catch(() => listToSave);
        setPaymentNumbersList(saved);
        notifySuccess(
          tx(
            lang,
            `Numéros de paiement mis à jour (${saved.filter((n) => n.enabled && n.phone).length} actifs) !`,
            `Ba nimero ya lifuti ebongisami !`,
            `Official payment numbers updated!`
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, 'Erreur sauvegarde des numéros de paiement.');
      } finally {
        setSavingPaymentNumbers(false);
      }
    });
  };

  const handleSaveAdZonePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-pub-zone-pricing', async () => {
      setSavingAdZonePricing(true);
      setActionNotice(null);
      try {
        const pProv = Math.max(0, Math.round(Number(adZonePricing.priceProvinceCdf || adZonePricing.provinceCdf) || 0));
        const pPays = Math.max(0, Math.round(Number(adZonePricing.pricePaysCdf || adZonePricing.paysCdf) || 0));
        const pInt = Math.max(0, Math.round(Number(adZonePricing.priceInternationalCdf || adZonePricing.internationalCdf) || 0));
        const cleanPayload: BillboardZonePricing = {
          provinceCdf: pProv,
          paysCdf: pPays,
          internationalCdf: pInt,
          priceProvinceCdf: pProv,
          pricePaysCdf: pPays,
          priceInternationalCdf: pInt,
          updatedAt: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
        };
        const srv = await api.adminUpdatePubPricing(cleanPayload).catch(() => null);
        const saved = await savePubZonePricingOnline(cleanPayload, {
          requireGoogleAuth: isFirebaseAdminSignedIn(),
        }).catch(() => cleanPayload);
        setAdZonePricing(saved);
        notifySuccess(
          `Tarifs Panneau Publicitaire sauvegardés (Province: ${formatSpaced(saved.priceProvinceCdf ?? 0)} CDF | Pays: ${formatSpaced(saved.pricePaysCdf ?? 0)} CDF | International: ${formatSpaced(saved.priceInternationalCdf ?? 0)} CDF).`
        );
        loadOverview(true);
        onDataChanged();
      } catch (err) {
        notifyError(err, 'Erreur sauvegarde prix Panneau Publicitaire.');
      } finally {
        setSavingAdZonePricing(false);
      }
    });
  };

  const handleEnterClientModeClick = async () => {
    if (!onEnterClientMode || enteringClientMode) return;
    setEnteringClientMode(true);
    try {
      await onEnterClientMode();
    } finally {
      setEnteringClientMode(false);
    }
  };

  const handleAddPaymentNumber = async () => {
    if (!newOpPhone.trim() || !newOpAccountName.trim()) {
      setActionNotice(
        tx(
          lang,
          'Veuillez saisir le numéro et le nom accepté.',
          'Koma nimero mpe kombo ya solo.',
          'Please enter the phone number and accepted account name.'
        )
      );
      return;
    }
    const defaultLabel =
      newOpName === 'M-Pesa' ? 'Vodacom M-Pesa' : newOpName === 'Orange Money' ? 'Orange Money' : 'Airtel Money';
    const nextEntry: PaymentNumberEntry = {
      id: `paynum-${Date.now()}`,
      operator: newOpName,
      label: defaultLabel,
      phone: newOpPhone.trim(),
      acceptedName: newOpAccountName.trim(),
      enabled: true,
      order: paymentNumbersList.length + 1,
    };
    const nextList = [...paymentNumbersList, nextEntry];
    setPaymentNumbersList(nextList);
    setNewOpPhone('');
    setNewOpAccountName('');
    await handleSavePaymentNumbers(nextList);
  };

  const handlePaymentCaptureDecision = async (
    pay: SubscriptionPayment,
    decision: 'VALIDER' | 'REFUSER'
  ) => {
    await runLocked(`admin-pay-decision-${pay.id}`, async () => {
      setPaymentDecisionBusyId(pay.id);
      setActionNotice(null);
      try {
        const reason =
          decision === 'REFUSER'
            ? tx(lang, 'Capture refusée par Administrateur NAYOPRO.', 'Fɔtɔ eboyami na Admin NAYOPRO.', 'Screenshot rejected by NAYOPRO Admin.')
            : undefined;
        const durationDays =
          pay.durationDays || (pay.categoryCode === 'A' ? 7 : pay.categoryCode === 'B' ? 15 : 30);
        const nowMs = Date.now();
        const validatedAtIso = new Date(nowMs).toISOString();
        const expiresAtIso = new Date(nowMs + durationDays * 86400 * 1000).toISOString();

        const res = await api.adminPaymentDecision(pay.id, decision, reason).catch(() => null);
        await updateAbonnementDecisionOnline(pay.id, {
          status: decision === 'VALIDER' ? 'Validé' : 'Rejeté',
          verificationStatus: decision === 'VALIDER' ? 'CORRECT' : 'REJETÉE',
          rejectionReason: reason,
          validatedAt: decision === 'VALIDER' ? validatedAtIso : undefined,
          expiresAt: decision === 'VALIDER' ? expiresAtIso : undefined,
        }).catch(() => {});

        const targetProvider =
          res?.provider || data?.providers.find((p) => p.id === pay.providerId || p.userId === pay.userId) || null;
        if (targetProvider) {
          const updatedProvider: ExpertProfile = {
            ...targetProvider,
            subscriptionStatus: decision === 'VALIDER' ? 'ACTIF' : 'INACTIF',
            subscriptionCategory: pay.categoryCode || targetProvider.subscriptionCategory || 'C',
            subscriptionStartAt: decision === 'VALIDER' ? validatedAtIso : targetProvider.subscriptionStartAt,
            subscriptionEndAt: decision === 'VALIDER' ? expiresAtIso : targetProvider.subscriptionEndAt,
            subscriptionRejectionReason: decision === 'REFUSER' ? reason : undefined,
            verified: decision === 'VALIDER' ? true : targetProvider.verified,
          };
          await publishProviderAndSubscriberOnline(updatedProvider, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
        }
        if (res) {
          setData((prev) => (prev ? { ...prev, payments: res.payments, stats: res.stats, logs: res.logs } : prev));
        }
        setCapturePreviewPayment(null);
        setCaptureZoomed(false);
        notifySuccess(
          decision === 'VALIDER'
            ? tx(
                lang,
                `Abonnement VALIDÉ en 1 clic pour ${pay.providerName} — Profil ACTIF jusqu'au ${formatDateTimeExactCongo(expiresAtIso, lang).full} !`,
                `Abonnement ENDIMAMI mpo na ${pay.providerName} — Profil ACTIF kino ${formatDateTimeExactCongo(expiresAtIso, lang).full} !`,
                `Subscription VALIDATED for ${pay.providerName} — Active until ${formatDateTimeExactCongo(expiresAtIso, lang).full}!`
              )
            : tx(
                lang,
                `Capture refusée pour ${pay.providerName}.`,
                `Fɔtɔ eboyami mpo na ${pay.providerName}.`,
                `Screenshot rejected for ${pay.providerName}.`
              )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur lors de la décision sur la capture.', 'Libunga na kondima to koboya fɔtɔ.', 'Error processing screenshot decision.')
        );
      } finally {
        setPaymentDecisionBusyId(null);
      }
    });
  };

  const handleVerifyReference = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeRefKey(verifyRefInput);
    if (cleaned.length < 3) return;
    setVerifyingRef(true);
    setVerifyRefResult(null);
    try {
      const [srvRes, fsRes] = await Promise.all([
        api.adminVerifyReference(cleaned).catch(() => null),
        lookupReferenceOnline(cleaned).catch(() => null),
      ]);
      const localPay = [...firestoreAbonnements, ...(data?.payments || [])].find(
        (p) => normalizeRefKey(p.transactionRef) === cleaned
      );
      const localAttempt = [...firestoreBlockedAttempts, ...(data?.blockedAttempts || [])].find(
        (a) => normalizeRefKey(a.transactionRef) === cleaned
      );

      if (fsRes?.referenceCheck?.used) {
        const rc = fsRes.referenceCheck;
        const matchedPay = fsRes.matchingAbonnements[0] || localPay;
        setVerifyRefResult({
          exists: true,
          blocked: Boolean(localAttempt),
          message: `Référence DÉJÀ UTILISÉE le ${formatDateTimeExactCongo(rc.usedAtIso, lang).full} par ${rc.subscriberName || matchedPay?.providerName || 'Membre'} (${formatSpaced(rc.amountCdf || matchedPay?.amountCdf || 0)} CDF).`,
          payment: matchedPay,
          attempt: localAttempt,
          providerName: rc.subscriberName || matchedPay?.providerName,
          validatedAt: matchedPay?.validatedAt || rc.usedAtIso,
          amountCdf: rc.amountCdf || matchedPay?.amountCdf,
          operator: rc.operator || matchedPay?.operator,
          categoryLabel: matchedPay?.categoryLabel || (matchedPay?.categoryCode ? `Catégorie ${matchedPay.categoryCode}` : undefined),
        });
      } else if (srvRes && (srvRes.exists || srvRes.blocked)) {
        setVerifyRefResult(srvRes);
      } else if (localPay || localAttempt) {
        setVerifyRefResult({
          exists: Boolean(localPay),
          blocked: Boolean(localAttempt),
          message: localAttempt
            ? `Référence BLOQUÉE (${localAttempt.reasonCode}) : ${localAttempt.detail}`
            : `Référence trouvée pour ${localPay?.providerName} (${localPay?.status}).`,
          payment: localPay,
          attempt: localAttempt,
          providerName: localPay?.providerName || localAttempt?.userName,
          validatedAt: localPay?.validatedAt || localPay?.createdAt,
          amountCdf: localPay?.amountCdf || localAttempt?.paidAmountCdf,
          operator: localPay?.operator || localAttempt?.operator,
          categoryLabel: localPay?.categoryLabel,
        });
      } else {
        setVerifyRefResult({
          exists: false,
          blocked: false,
          message: `Référence ${cleaned} : LIBRE — Jamais utilisée sur NAYOPRO.`,
        });
      }
    } finally {
      setVerifyingRef(false);
    }
  };

  const handleReviewBlockedAttempt = async (attemptId: string) => {
    try {
      await Promise.all([
        markBlockedAttemptReviewedOnline(attemptId).catch(() => {}),
        api.adminReviewBlockedAttempt(attemptId).catch(() => {}),
      ]);
      setFirestoreBlockedAttempts((prev) =>
        prev.map((item) => (item.id === attemptId ? { ...item, reviewed: true } : item))
      );
      notifySuccess(tx(lang, 'Alerte sécurité marquée comme vérifiée.', 'Likebisi etalami.', 'Security alert marked as reviewed.'));
      loadOverview();
    } catch (err) {
      notifyError(err, 'Erreur mise à jour sécurité.');
    }
  };

  const handleCheckFirebaseReadiness = async () => {
    setCheckingFirebaseReady(true);
    try {
      const res = (await verifyFirebaseCollectionsReadyOnline()) as any;
      const msg = typeof res === 'object' && res?.message ? res.message : 'Toutes les collections Firebase sont prêtes et vérifiées.';
      const details = typeof res === 'object' && res?.details ? res.details : 'Firestore & Storage configurés sans erreur.';
      setFirebaseReadinessBanner({ message: msg, details });
      notifySuccess(msg);
    } catch (err) {
      notifyError(err, 'Vérification Firebase incomplète.');
    } finally {
      setCheckingFirebaseReady(false);
    }
  };

  const handleSearchReclamation = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = reclamationQuery.trim();
    if (q.length < 3) return;
    setReclamationBusy(true);
    setReclamationProofPreview(null);
    try {
      const srv = await api.adminSearchReclamation(q).catch(() => null);
      const normRef = normalizeRefKey(q);
      const digits = q.replace(/\D/g, '');
      const shortDigits = digits.slice(-8);
      const matchPhone = (p?: string) => {
        if (!p || shortDigits.length < 6) return false;
        const d = p.replace(/\D/g, '');
        return d.includes(shortDigits) || shortDigits.includes(d.slice(-8));
      };

      const abosMap = new Map<string, SubscriptionPayment>();
      for (const a of [...(srv?.leftAbonnements || []), ...firestoreAbonnements, ...(data?.payments || [])]) {
        const isHit =
          (normRef.length >= 4 && normalizeRefKey(a.transactionRef).includes(normRef)) ||
          matchPhone(a.payerPhone) ||
          (a.providerName || '').toLowerCase().includes(q.toLowerCase());
        if (isHit || (srv?.leftAbonnements || []).some((x: any) => x.id === a.id)) {
          abosMap.set(a.id, a);
        }
      }

      const smsMap = new Map<string, PaiementRecu>();
      for (const s of [...(srv?.rightPaiementsRecus || []), ...firestorePaiementsRecus, ...(data?.paiementsRecus || [])]) {
        const isHit =
          (normRef.length >= 4 && normalizeRefKey(s.reference || s.transactionRef || '').includes(normRef)) ||
          matchPhone(s.numeroPayeur || s.senderPhone);
        if (isHit || (srv?.rightPaiementsRecus || []).some((x: any) => x.id === s.id)) {
          smsMap.set(s.id, s);
        }
      }

      const blkMap = new Map<string, BlockedAttemptRecord>();
      for (const b of [...(srv?.blockedAttempts || []), ...firestoreBlockedAttempts, ...(data?.blockedAttempts || [])]) {
        const isHit =
          (normRef.length >= 4 && normalizeRefKey(b.transactionRef).includes(normRef)) ||
          matchPhone(b.userPhone);
        if (isHit || (srv?.blockedAttempts || []).some((x: any) => x.id === b.id)) {
          blkMap.set(b.id, b);
        }
      }

      const leftAbonnements = Array.from(abosMap.values());
      const rightPaiementsRecus = Array.from(smsMap.values());
      const blockedAttempts = Array.from(blkMap.values());

      const exactSmsMatch =
        srv?.exactSmsMatch ||
        rightPaiementsRecus.find((sms) =>
          leftAbonnements.some(
            (abo) =>
              normalizeRefKey(abo.transactionRef) === normalizeRefKey(sms.reference || sms.transactionRef || '') &&
              Math.abs((abo.paidAmountCdf ?? abo.amountCdf) - (sms.montant ?? sms.amountCdf ?? 0)) <= 5
          )
        ) ||
        (rightPaiementsRecus.length > 0 && blockedAttempts.length === 0 ? rightPaiementsRecus[0] : null);

      const suggestedVerdict: ReclamationVerdict = exactSmsMatch ? 'VRAI' : 'FAUX';
      setReclamationResult({
        query: q,
        leftAbonnements,
        rightPaiementsRecus,
        blockedAttempts,
        matchedUser: srv?.matchedUser || null,
        matchedProvider: srv?.matchedProvider || null,
        suggestedVerdict,
        exactSmsMatch,
      });
      setReclamationNotes(
        suggestedVerdict === 'VRAI'
          ? `Paiement confirmé dans paiements_recus (Réf ${exactSmsMatch?.reference}, ${formatSpaced(exactSmsMatch?.montant || 0)} CDF).`
          : `Aucune preuve de paiement reçue dans paiements_recus pour « ${q} ».`
      );
    } finally {
      setReclamationBusy(false);
    }
  };

  const handleResolveReclamation = async (verdict: ReclamationVerdict, approveAccount: boolean) => {
    if (!reclamationResult) return;
    setReclamationBusy(true);
    try {
      const targetAbo = reclamationResult.leftAbonnements[0];
      const targetSms = reclamationResult.exactSmsMatch || reclamationResult.rightPaiementsRecus[0];
      const clientName =
        targetAbo?.providerName ||
        reclamationResult.matchedProvider?.name ||
        reclamationResult.matchedUser?.name ||
        reclamationResult.query;
      const clientPhone =
        targetAbo?.payerPhone ||
        reclamationResult.matchedUser?.phone ||
        reclamationResult.matchedProvider?.phone ||
        '';
      const refText = targetAbo?.transactionRef || targetSms?.reference || reclamationResult.query;

      const proofMsg =
        verdict === 'FAUX'
          ? `NAYOPRO — Vérification officielle de réclamation\nClient / Tél : ${clientName} (${clientPhone || reclamationResult.query})\nRéférence déclarée : ${refText}\nCaptures soumises : ${reclamationResult.leftAbonnements.length}\nSMS Mobile Money reçus sur compte NAYOPRO : ${reclamationResult.rightPaiementsRecus.length} (AUCUNE TRACE CONFIRMÉE)\nTentatives bloquées : ${reclamationResult.blockedAttempts.length}\nDécision : 🔴 C'EST FAUX — Paiement non reçu. Merci d'envoyer un vrai transfert CDF vers le numéro officiel NAYOPRO.`
          : `NAYOPRO — Paiement confirmé\nClient : ${clientName}\nRéférence : ${refText}\nMontant reçu : ${formatSpaced(targetSms?.montant || targetAbo?.amountCdf || 0)} CDF\nDécision : 🟢 C'EST VRAI — Compte activé.`;

      if (verdict === 'FAUX') {
        setReclamationProofPreview(proofMsg);
      }

      const res = await api.adminSaveReclamation({
        searchQuery: reclamationResult.query,
        phone: clientPhone || undefined,
        transactionRef: refText || undefined,
        abonnementId: targetAbo?.id,
        paiementRecuId: targetSms?.id,
        providerName: clientName,
        verdict,
        notes: reclamationNotes.trim(),
        proofMessageForClient: proofMsg,
        approveAccount,
      });

      await saveReclamationOnline(res.reclamation).catch(() => {});

      if (verdict === 'VRAI' && approveAccount && targetAbo) {
        const nowMs = Date.now();
        const days = targetAbo.durationDays || (targetAbo.categoryCode === 'A' ? 7 : targetAbo.categoryCode === 'B' ? 15 : 30);
        const validatedAtIso = new Date(nowMs).toISOString();
        const expiresAtIso = new Date(nowMs + days * 86400000).toISOString();
        await updateAbonnementDecisionOnline(targetAbo.id, {
          status: 'Validé',
          verificationStatus: 'CORRECT',
          triageColor: 'VERT',
          triageLabel: '🟢 VERT (Réclamation confirmée VRAI)',
          matchedPaiementRecuId: targetSms?.id,
          validatedAt: validatedAtIso,
          expiresAt: expiresAtIso,
        }).catch(() => {});
      }
      if (res.provider) {
        await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
      }
      setFirestoreReclamations((prev) => [res.reclamation, ...prev.filter((r) => r.id !== res.reclamation.id)]);
      notifySuccess(
        verdict === 'VRAI'
          ? `Réclamation approuvée (VRAI) — Compte activé pour ${clientName}.`
          : `Réclamation classée FAUX — Compte maintenu bloqué et preuve prête pour ${clientName}.`
      );
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur enregistrement réclamation.');
    } finally {
      setReclamationBusy(false);
    }
  };

  const handleSavePaiementRecu = async (e: React.FormEvent) => {
    e.preventDefault();
    setSmsSaving(true);
    try {
      const res = await api.adminAddPaiementRecu({
        montant: smsMontantInput ? Math.round(Number(smsMontantInput)) : undefined,
        reference: smsRefInput.trim() || undefined,
        numeroPayeur: smsPayeurInput.trim() || undefined,
        operateur: smsOpInput,
        rawMessage: smsRawInput.trim() || undefined,
        source: 'ADMIN_MANUAL',
      });
      await savePaiementRecuOnline(res.paiementRecu).catch(() => {});
      setFirestorePaiementsRecus((prev) => [
        res.paiementRecu,
        ...prev.filter((p) => p.id !== res.paiementRecu.id),
      ]);
      setSmsMontantInput('');
      setSmsRefInput('');
      setSmsPayeurInput('');
      setSmsRawInput('');
      notifySuccess(
        res.paiementRecu.matchedAbonnementId
          ? `SMS enregistré dans paiements_recus et croisé avec un abonnement (Triage VERT).`
          : `SMS enregistré dans paiements_recus (aucun abonnement associé — transfert non bloqué).`
      );
      loadOverview(true);
    } catch (err) {
      notifyError(err, 'Erreur enregistrement SMS paiements_recus.');
    } finally {
      setSmsSaving(false);
    }
  };

  const handleCreateAndActivateMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createMemName.trim() || createMemPhone.trim().length < 8) {
      setActionNotice(tx(lang, 'Nom et téléphone requis.', 'Kombo mpe nimero esengeli.', 'Name and phone required.'));
      return;
    }
    setCreatingMember(true);
    setActionNotice(null);
    try {
      const amountNum =
        Math.round(Number(createMemAmountCdf)) ||
        getCategoryPriceForProfile(data?.subscriptionConfig, createMemAccountCat, createMemCatCode);
      const res = await api.adminCreateAndActivateMember({
        name: createMemName.trim(),
        phone: createMemPhone.trim(),
        role: createMemRole,
        accountCategory: createMemAccountCat,
        profession: createMemProfession.trim() || createMemAccountCat,
        province: createMemProvince,
        commune: createMemCommune,
        categoryCode: createMemCatCode,
        operator: createMemOperator,
        amountCdf: amountNum,
        transactionRef: createMemTxRef.trim() || `ADM-${Date.now().toString(36).toUpperCase()}`,
      });
      await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
      await createAbonnementOnline(res.payment, { adminDirectValidate: true }).catch(() => {});
      setShowCreateMemberModal(false);
      setCreateMemName('');
      setCreateMemPhone('');
      setCreateMemProfession('');
      setCreateMemTxRef('');
      notifySuccess(
        tx(
          lang,
          `Compte créé et activé pour ${res.user.name} (${res.user.matricule || '-'}) jusqu'au ${formatDateTimeExactCongo(res.provider.subscriptionEndAt, lang).full} !`,
          `Compte esalami mpe efungwami mpo na ${res.user.name} !`,
          `Account created and activated for ${res.user.name}!`
        )
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur création/activation compte membre.');
    } finally {
      setCreatingMember(false);
    }
  };

  const handleExportAllData = async () => {
    await runLocked(
      'dl-export-backup',
      async () => {
        setExportingBackup(true);
        setActionNotice(null);
        try {
          const payload = await api.adminExportData();
          const jsonStr = JSON.stringify(payload, null, 2);
          const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `NAYOPRO-sauvegarde-complete-${new Date().toISOString().slice(0, 10)}.json`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          URL.revokeObjectURL(url);
          setActionNotice(tx(lang, 'Sauvegarde complète exportée sur votre appareil !', 'Sauvegarde mobimba ebimi na appareil na yo !', 'Full backup exported to your device!', 'Nakala rudufu imehamishwa!'));
        } catch (err) {
          setActionNotice(err instanceof Error ? err.message : tx(lang, "Erreur lors de l'exportation des données.", 'Libunga na kobimisa ba données.', 'Error exporting data.', 'Hitilafu ya kuhamisha data.'));
        } finally {
          setExportingBackup(false);
        }
      },
      { minSpinnerMs: 280 }
    );
  };

  const handleSelectBackupFile = async (file: File | null) => {
    if (!file) return;
    setActionNotice(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      const candidate = (parsed.data && typeof parsed.data === 'object' ? parsed.data : parsed) as Record<string, unknown>;
      if (!candidate || (!Array.isArray(candidate.users) && !Array.isArray(candidate.providers))) {
        setActionNotice(tx(lang, 'Ce fichier JSON ne contient pas de sauvegarde NAYOPRO valide.', 'Fichier JSON oyo ezali sauvegarde ya solo ya NAYOPRO te.', 'This JSON file does not contain a valid NAYOPRO backup.', 'Faili hili la JSON si halali.'));
        return;
      }
      setPendingBackupImport({
        fileName: file.name,
        rawPayload: parsed,
        summary: {
          users: Array.isArray(candidate.users) ? candidate.users.length : 0,
          providers: Array.isArray(candidate.providers) ? candidate.providers.length : 0,
          partners: Array.isArray(candidate.partners) ? candidate.partners.length : 0,
          billboardAds: Array.isArray(candidate.billboardAds) ? candidate.billboardAds.length : 0,
          materials: Array.isArray(candidate.materials) ? candidate.materials.length : 0,
          quotes: Array.isArray(candidate.quotes) ? candidate.quotes.length : 0,
          invoices: Array.isArray(candidate.invoices) ? candidate.invoices.length : 0,
          problemRequests: Array.isArray(candidate.problemRequests) ? candidate.problemRequests.length : 0,
        },
      });
    } catch {
      setActionNotice(tx(lang, 'Impossible de lire ce fichier de sauvegarde JSON.', 'Ekoki te kotanga fichier JSON oyo.', 'Unable to read this JSON backup file.', 'Imeshindwa kusoma faili la JSON.'));
    }
  };

  const handleConfirmBackupImport = async () => {
    if (!pendingBackupImport) return;
    setImportingBackup(true);
    setActionNotice(null);
    try {
      const res = await api.adminImportData(pendingBackupImport.rawPayload, true);
      setPendingBackupImport(null);
      setActionNotice(
        tx(
          lang,
          `Données restaurées avec succès : ${res.counts.users || 0} membres, ${res.counts.providers || 0} experts/vendeurs, ${res.counts.partners || 0} partenaires, ${res.counts.billboardAds || 0} campagnes.`,
          `Ba données ezongi malamu : ${res.counts.users || 0} basali, ${res.counts.providers || 0} experts/bateki, ${res.counts.partners || 0} partenaires, ${res.counts.billboardAds || 0} pubs.`,
          `Data successfully restored: ${res.counts.users || 0} members, ${res.counts.providers || 0} experts/sellers, ${res.counts.partners || 0} partners, ${res.counts.billboardAds || 0} campaigns.`,
          `Data imerejeshwa kikamilifu.`
        )
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, "Erreur lors de l'importation des données.", 'Libunga na kokotisa ba données.', 'Error importing data.', 'Hitilafu ya kuingiza data.'));
    } finally {
      setImportingBackup(false);
    }
  };

  const exportMembersCsv = (rows: ReturnType<typeof getUserMeta>[]) => {
    const headers = [
      tx(lang, 'Matricule', 'Matricule', 'ID Code', 'Nambari'),
      tx(lang, 'Noms', 'Kombo', 'Names', 'Majina'),
      tx(lang, 'Catégorie', 'Lolenge', 'Category', 'Aina'),
      'WhatsApp',
      tx(lang, 'Code Secret', 'Code Secret', 'Secret Code', 'Msimbo wa Siri'),
      tx(lang, 'Province', 'Etuka', 'Province', 'Mkoa'),
      tx(lang, 'Commune', 'Komini', 'Municipality', 'Wilaya'),
      tx(lang, 'Quartier', 'Kartie', 'Neighborhood', 'Mtaa'),
      tx(lang, 'Avenue', 'Balabala', 'Avenue', 'Barabara'),
      tx(lang, 'Parcelle', 'Lopango', 'Plot', 'Kiwanja'),
      'GPS',
      tx(lang, 'Métier', 'Mosala', 'Trade', 'Kazi'),
      tx(lang, 'Inscription', 'Bokomi', 'Registration', 'Usajili'),
      tx(lang, 'Statut', 'Statut', 'Status', 'Hali'),
    ];
    const escape = (v: string) => `"${String(v || '').replace(/"/g, '""')}"`;
    const csvRows = [
      headers.map(escape).join(';'),
      ...rows.map((m) =>
        [
          m.user.matricule || m.user.jobMatricule || '',
          m.user.name,
          m.categoryLabel,
          m.user.phone,
          m.user.adminVisibleCode || tx(lang, 'Non défini', 'Ekomami te', 'Not set', 'Haijawekwa'),
          m.province,
          m.commune,
          m.quartier,
          m.user.avenue || '',
          m.user.parcelNumber || '',
          m.gpsLat != null && m.gpsLng != null ? `${m.gpsLat},${m.gpsLng}` : '',
          m.metier,
          new Date(m.user.createdAt).toLocaleDateString(lang === 'en' ? 'en-US' : 'fr-FR'),
          m.statusLabel,
        ]
          .map(escape)
          .join(';')
      ),
    ];
    const blob = new Blob([`\uFEFF${csvRows.join('\n')}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-membres-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSingleMemberHtml = (dossier: AdminMemberDossierResponse) => {
    const u = dossier.user;
    const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${tx(lang, 'Fiche', 'Dossier', 'Profile', 'Faili')} ${u.name}</title>
<style>body{font-family:Arial,sans-serif;padding:24px;color:#0f172a}h1{color:#071A3E}table{width:100%;border-collapse:collapse;margin-top:12px}th,td{border:1px solid #cbd5e1;padding:8px;font-size:12px;text-align:left}th{background:#f1f5f9}</style></head>
<body><h1>NAYOPRO — ${tx(lang, 'Fiche Membre Complète', 'Dossier Mobimba', 'Full Member Profile', 'Faili Kamili la Mwanachama')}</h1>
<p><strong>${tx(lang, 'Nom', 'Kombo', 'Name', 'Jina')} :</strong> ${u.name} · <strong>Matricule :</strong> ${u.matricule || u.jobMatricule || '-'}</p>
<p><strong>WhatsApp :</strong> ${u.phone} · <strong>${tx(lang, 'Code Secret', 'Code Secret', 'Secret Code', 'Msimbo wa Siri')} :</strong> ${u.adminVisibleCode || tx(lang, 'Non défini', 'Ekomami te', 'Not set', 'Haijawekwa')}</p>
<p><strong>${tx(lang, 'Adresse', 'Adresi', 'Address', 'Anwani')} :</strong> ${u.province || '-'} / ${u.commune || '-'} / Q.${u.quartier || '-'} / Av.${u.avenue || '-'} / N°${u.parcelNumber || '-'}</p>
<h2>${tx(lang, 'Devis', 'Ba Devis', 'Quotes', 'Makadirio')} (${dossier.quotes.length})</h2><table><tr><th>${tx(lang, 'Numéro', 'Nimero', 'Number', 'Nambari')}</th><th>${tx(lang, 'Service', 'Mosala', 'Service', 'Huduma')}</th><th>${tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}</th><th>${tx(lang, 'Statut', 'Statut', 'Status', 'Hali')}</th></tr>
${dossier.quotes.map((q) => `<tr><td>${q.quoteNumber || q.id}</td><td>${q.service}</td><td>${q.proposal?.totalCdf ?? (Number(q.budgetCdf) || 0)}</td><td>${q.status}</td></tr>`).join('')}</table>
<h2>${tx(lang, 'Factures', 'Ba Factures', 'Invoices', 'Ankara')} (${dossier.invoices.length})</h2><table><tr><th>${tx(lang, 'Numéro', 'Nimero', 'Number', 'Nambari')}</th><th>${tx(lang, 'Service', 'Mosala', 'Service', 'Huduma')}</th><th>${tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}</th><th>${tx(lang, 'Mode', 'Nzela', 'Method', 'Njia')}</th></tr>
${dossier.invoices.map((i) => `<tr><td>${i.invoiceNumber}</td><td>${i.service}</td><td>${i.amountCdf}</td><td>${i.paymentMethod || tx(lang, 'Espèces', 'Mbongo', 'Cash', 'Taslimu')}</td></tr>`).join('')}</table>
</body></html>`;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fiche-${u.matricule || u.id}.html`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const downloadInvoiceHtml = (inv: InvoiceRecord) => {
    const html = buildOfficialInvoiceHtml(inv, settingsForm);
    downloadHtmlDocument(html, `${inv.invoiceNumber}.html`);
  };

  const getUserMeta = (u: UserAccount) => {
    const providers = data?.providers || [];
    const reports = data?.reports || [];
    const apps = data?.applications || [];
    const provider = u.providerId ? providers.find((p) => p.id === u.providerId) || null : null;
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
      provider?.profession || (u.jobMatricule ? userApps[0]?.skills || tx(lang, 'Postulant Emploi', 'Moluki Mosala', 'Job Applicant', 'Mwombaji Kazi') : tx(lang, 'Client NAYOPRO', 'Client NAYOPRO', 'NAYOPRO Client', 'Mteja wa NAYOPRO'));
    const province = provider?.province || u.province || 'Kinshasa';
    const commune = provider?.commune || u.commune || 'Gombe';
    const quartier = provider?.quartier || u.quartier || '';
    const gpsLat = typeof provider?.gpsLat === 'number' ? provider.gpsLat : u.gpsLat ?? null;
    const gpsLng = typeof provider?.gpsLng === 'number' ? provider.gpsLng : u.gpsLng ?? null;

    return {
      user: u,
      provider,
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
  };

  const searchNeedle = globalSearch.trim().toLowerCase();
  const matchesSearch = (items: Array<string | undefined | null>) =>
    !searchNeedle || items.some((v) => (v || '').toLowerCase().includes(searchNeedle));

  const matchesMemberDate = (iso: string, df: MemberDateFilter): boolean => {
    if (df === 'ALL') return true;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return false;
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const ms = d.getTime();
    if (df === 'TODAY') return ms >= startToday;
    if (df === 'YESTERDAY') return ms >= startToday - 86400000 && ms < startToday;
    if (df === 'WEEK') return ms >= startToday - 6 * 86400000;
    return true;
  };

  const nonAdminUsers = useMemo(() => (data?.users || []).filter((u) => u.role !== 'ADMIN'), [data?.users]);

  const memberMetas = useMemo(() => nonAdminUsers.map(getUserMeta), [nonAdminUsers, data?.providers, data?.reports, data?.applications]);

  const memberCountsByTab = useMemo(() => {
    const counts: Record<MemberTab, number> = {
      TOUS: memberMetas.length,
      CLIENTS: 0,
      EXPERTS: 0,
      VENDEURS: 0,
      FOURNISSEURS: 0,
      POSTULANTS: 0,
      ENTREPRISES: 0,
    };
    for (const m of memberMetas) {
      if (m.user.role === 'CLIENT') counts.CLIENTS += 1;
      if (m.provider?.accountCategory === 'EXPERT') counts.EXPERTS += 1;
      if (m.provider?.accountCategory === 'VENDEUR') counts.VENDEURS += 1;
      if (m.provider?.accountCategory === 'FOURNISSEUR') counts.FOURNISSEURS += 1;
      if (m.provider?.accountCategory === 'ENTREPRISE') counts.ENTREPRISES += 1;
      if (m.user.jobMatricule) counts.POSTULANTS += 1;
    }
    return counts;
  }, [memberMetas]);

  const filteredMembers = useMemo(() => {
    return memberMetas.filter((m) => {
      if (memberTab === 'CLIENTS' && m.user.role !== 'CLIENT') return false;
      if (memberTab === 'EXPERTS' && m.provider?.accountCategory !== 'EXPERT') return false;
      if (memberTab === 'VENDEURS' && m.provider?.accountCategory !== 'VENDEUR') return false;
      if (memberTab === 'FOURNISSEURS' && m.provider?.accountCategory !== 'FOURNISSEUR') return false;
      if (memberTab === 'ENTREPRISES' && m.provider?.accountCategory !== 'ENTREPRISE') return false;
      if (memberTab === 'POSTULANTS' && !m.user.jobMatricule) return false;
      if (memberStatusFilter !== 'ALL' && m.statusLabel !== memberStatusFilter) return false;
      if (memberProvinceFilter !== 'ALL' && m.province !== memberProvinceFilter) return false;
      if (!matchesMemberDate(m.user.createdAt, memberDateFilter)) return false;
      return matchesSearch([
        m.user.name,
        m.user.phone,
        m.user.matricule,
        m.user.jobMatricule,
        m.provider?.matricule,
        m.metier,
        m.province,
        m.commune,
        m.quartier,
        m.user.avenue,
      ]);
    });
  }, [memberMetas, memberTab, memberDateFilter, memberStatusFilter, memberProvinceFilter, searchNeedle]);

  const subscriptionBuckets = useMemo(() => {
    const nowMs = Date.now();
    const out: Record<SubscriptionTab, ReturnType<typeof getUserMeta>[]> = {
      ACTIFS: [],
      EN_ATTENTE: [],
      EXPIRING_3D: [],
      EXPIRED: [],
      BLOCKED: [],
    };
    for (const m of memberMetas) {
      if (!m.provider && !m.user.jobMatricule) continue;
      if (m.user.suspended || m.provider?.subscriptionStatus === 'SUSPENDU') {
        out.BLOCKED.push(m);
      } else if (m.provider) {
        const endMs = m.provider.subscriptionEndAt ? Date.parse(m.provider.subscriptionEndAt) : null;
        if (m.provider.subscriptionStatus === 'ACTIF') {
          if (endMs && endMs <= nowMs) out.EXPIRED.push(m);
          else if (endMs && endMs <= nowMs + 3 * 86400000) out.EXPIRING_3D.push(m);
          else out.ACTIFS.push(m);
        } else if (m.provider.subscriptionStatus === 'EXPIRÉ' || m.provider.subscriptionStatus === 'INACTIF') {
          out.EXPIRED.push(m);
        } else {
          out.EN_ATTENTE.push(m);
        }
      } else if (m.user.jobMatricule) {
        if (m.user.jobStatus === 'ACTIF') out.ACTIFS.push(m);
        else out.EN_ATTENTE.push(m);
      }
    }
    return out;
  }, [memberMetas]);

  const allAdComments = useMemo(() => {
    const out: { ad: BillboardAd; comment: NonNullable<BillboardAd['comments']>[number] }[] = [];
    for (const ad of firestoreBillboardAds) {
      for (const c of ad.comments || []) {
        out.push({ ad, comment: c });
      }
    }
    return out.sort((a, b) => Date.parse(b.comment.createdAt) - Date.parse(a.comment.createdAt));
  }, [firestoreBillboardAds]);

  const invoiceTotals = useMemo(() => {
    const now = Date.now();
    const todayKey = new Date().toISOString().slice(0, 10);
    const weekAgo = now - 7 * 86400000;
    const monthPrefix = todayKey.slice(0, 7);
    let todayCdf = 0;
    let weekCdf = 0;
    let monthCdf = 0;
    let allCdf = 0;
    for (const inv of data?.invoices || []) {
      if (inv.archived) continue;
      allCdf += inv.amountCdf;
      if (inv.createdAt.slice(0, 10) === todayKey) todayCdf += inv.amountCdf;
      if (Date.parse(inv.createdAt) >= weekAgo) weekCdf += inv.amountCdf;
      if (inv.createdAt.slice(0, 7) === monthPrefix) monthCdf += inv.amountCdf;
    }
    return { todayCdf, weekCdf, monthCdf, allCdf };
  }, [data?.invoices]);

  const effectiveVisitorStats: VisitorStats = useMemo(() => {
    const serverVisitorRaw = (
      data as unknown as { visitorStats?: { total: number; dailyLog: Record<string, number> } } | null
    )?.visitorStats;
    const serverVisitorStats = computeVisitorAggregates(
      serverVisitorRaw?.total || 0,
      serverVisitorRaw?.dailyLog || {}
    );
    if (visitorStats && visitorStats.total >= serverVisitorStats.total) {
      return visitorStats;
    }
    return serverVisitorStats;
  }, [visitorStats, data]);

  const mergedAdminAds = useMemo(() => {
    const deletedIds = getLocallyDeletedAdIds();
    const serverDeleted = Array.isArray(data?.deletedBillboardAdIds) ? data.deletedBillboardAdIds : [];
    for (const id of serverDeleted) deletedIds.add(id);
    const byId = new Map<string, BillboardAd>();
    for (const ad of (Array.isArray(firestoreBillboardAds) ? firestoreBillboardAds : [])) {
      if (ad && ad.id && !deletedIds.has(ad.id)) {
        byId.set(ad.id, ad);
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
      const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
      return bTime - aTime;
    });
  }, [data?.deletedBillboardAdIds, firestoreBillboardAds]);

  if (loading && (!serverVerifiedAdmin || !data)) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10 text-sm text-slate-500">
        Vérification serveur sécurisée du COMPTE ADMINISTRATEUR NAYOPRO...
      </div>
    );
  }

  if (!serverVerifiedAdmin || errorMsg || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-4">
        <div className="p-5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold space-y-3">
          <p>{errorMsg || 'Vérification serveur Administrateur requise.'}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadOverview(false)}
              className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold hover:bg-[#0D3678]"
            >
              Réessayer
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-xl bg-white border border-red-300 text-red-700 text-xs font-extrabold hover:bg-red-100"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { stats, securityAlerts } = data;
  const activeAdsCount = mergedAdminAds.filter((a) => a.status === 'ACTIVE' && String(a.statut || '').toLowerCase() !== 'inactif').length;
  const openSosCount = (data.sosAlerts || []).filter((s) => s.status !== 'RÉSOLU').length;
  const openProblemsCount = (data.problemRequests || []).filter((p) => p.status === 'NOUVEAU').length;
  const unreadNotificationsList = (data.adminNotifications || []).filter((n) => !n.read);
  const newContactMessagesCount = (data.contactMessages || []).filter((c) => c.status === 'NOUVEAU').length;
  const unreadUsers = lastSeenCounts ? Math.max(0, data.users.length - lastSeenCounts.users) : 0;
  const unreadDrafts = lastSeenCounts
    ? Math.max(0, (data.registrationDrafts?.length || 0) - lastSeenCounts.drafts)
    : 0;
  const unreadProblems = lastSeenCounts
    ? Math.max(0, (data.problemRequests?.length || 0) - lastSeenCounts.problems)
    : 0;
  const totalUnreadBell =
    unreadNotificationsList.length > 0
      ? unreadNotificationsList.length + unreadDrafts
      : unreadUsers + unreadDrafts + unreadProblems + newContactMessagesCount;

  const handleToggleBell = () => {
    if (!bellOpen) {
      setBellSnapshot({
        users: unreadUsers,
        drafts: unreadDrafts,
        problems: unreadProblems,
      });
      setLastSeenCounts({
        users: data.users.length,
        drafts: data.registrationDrafts?.length || 0,
        problems: data.problemRequests?.length || 0,
      });
      setBellOpen(true);
    } else {
      setBellOpen(false);
    }
  };

  const handleMarkNotificationsRead = async (notifId?: string) => {
    try {
      const res = await api.adminMarkNotificationsRead(notifId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              adminNotifications: res.adminNotifications,
              stats: res.stats,
            }
          : prev
      );
    } catch {
      // ignore transient network failure
    }
  };

  const totalRedAlerts =
    (securityAlerts?.newReports.length || 0) +
    (securityAlerts?.repeatReportedAccounts.length || 0) +
    (securityAlerts?.suspectConversations.length || 0) +
    openSosCount;

  const isAdExternal = (a: BillboardAd) => a.adType === 'externe' || a.type === 'externe' || a.transactionRef === 'EXTERNE-DIRECT';
  const externalAds = (Array.isArray(mergedAdminAds) ? mergedAdminAds : []).filter(isAdExternal);
  const accountAds = (Array.isArray(mergedAdminAds) ? mergedAdminAds : []).filter((a) => !isAdExternal(a));
  const filteredAdminAds =
    adListFilter === 'EXTERNE'
      ? externalAds
      : adListFilter === 'COMPTE'
        ? accountAds
        : mergedAdminAds;

  const pickerCandidates = nonAdminUsers.filter((u) => {
    const q = adClientSearch.trim().toLowerCase();
    if (!q) return true;
    return `${u.name} ${u.matricule || ''} ${u.phone} ${u.commune}`.toLowerCase().includes(q);
  });

  const selectedAccountUser = adTargetUserId && adTargetUserId !== '__FOUNDER__'
    ? data.users.find((u) => u.id === adTargetUserId)
    : undefined;
  const selectedAccountLabel =
    adTargetUserId === '__FOUNDER__'
      ? 'NAYOPRO (Fondateur) · +243 821 338 794'
      : selectedAccountUser
        ? `${selectedAccountUser.name} · ${selectedAccountUser.phone || selectedAccountUser.matricule || ''}`
        : '';

  const filteredQuotes = (data.quotes || []).filter(
    (q) =>
      (showArchivedQuotes ? true : !q.archived) &&
      matchesSearch([q.quoteNumber, q.clientName, q.clientMatricule, q.providerName, q.providerMatricule, q.service])
  );

  const filteredInvoices = (data.invoices || []).filter(
    (inv) =>
      (showArchivedInvoices ? true : !inv.archived) &&
      matchesSearch([inv.invoiceNumber, inv.clientName, inv.clientMatricule, inv.providerName, inv.service])
  );

  const filteredConversations = (data.conversations || []).filter((c) => {
    if (convFilter === 'suspect' && !c.hasSuspectWords) return false;
    if (convFilter === 'reported' && !c.reported) return false;
    return matchesSearch([c.clientName, c.clientMatricule, c.partnerName, c.partnerMatricule, c.subject]);
  });

  const maxDailyReg = Math.max(1, ...(data.dailySeries || []).map((d) => d.inscriptions));
  const maxDailyQuotes = Math.max(1, ...(data.dailySeries || []).map((d) => d.quotes));

  const maxDailyVisitors = Math.max(1, ...effectiveVisitorStats.last7Days.map((d) => d.count));

  const MENUS: { id: AdminMenu; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'dashboard', label: tr.menus.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'founder', label: tr.menus.founder, icon: <Crown className="w-4 h-4 text-[#FFC107]" />, badge: mergedAdminAds.length },
    { id: 'pricing', label: tr.menus.pricing, icon: <ArrowRightLeft className="w-4 h-4" /> },
    { id: 'visitors', label: tr.menus.visitors, icon: <BarChart3 className="w-4 h-4" />, badge: effectiveVisitorStats.total },
    { id: 'members', label: tr.menus.members, icon: <Users className="w-4 h-4" />, badge: nonAdminUsers.length },
    { id: 'subscriptions', label: tr.menus.subscriptions, icon: <BadgeCheck className="w-4 h-4" />, badge: subscriptionBuckets.EN_ATTENTE.length + (data.payments || []).filter((p) => p.status === 'En attente').length },
    { id: 'quotes', label: tr.menus.quotes, icon: <FileText className="w-4 h-4" />, badge: (data.quotes || []).length },
    { id: 'invoices', label: tr.menus.invoices, icon: <CreditCard className="w-4 h-4" />, badge: (data.invoices || []).length },
    {
      id: 'orders-market',
      label: tr.menus['orders-market'],
      icon: <Package className="w-4 h-4" />,
      badge: (data.materialOrders || []).filter((o) => o.status !== 'LIVRÉE' && o.status !== 'ANNULÉE').length,
    },
    { id: 'machinery', label: tr.menus.machinery, icon: <Truck className="w-4 h-4" />, badge: (data.machineryFleet || []).length },
    { id: 'ads', label: tr.menus.ads, icon: <Megaphone className="w-4 h-4" />, badge: activeAdsCount },
    { id: 'partenaires', label: tr.menus.partenaires, icon: <Handshake className="w-4 h-4" />, badge: data.partners?.length || 0 },
    { id: 'demandes-photo', label: tr.menus['demandes-photo'], icon: <Camera className="w-4 h-4" />, badge: openProblemsCount },
    { id: 'posters', label: tr.menus.posters, icon: <ImageIcon className="w-4 h-4" />, badge: (data.marketingPosters || []).length },
    { id: 'catalogue', label: tr.menus.catalogue, icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'espace', label: tr.menus.espace, icon: <Sparkles className="w-4 h-4" />, badge: data.espacePosts?.length || 0 },
    { id: 'security', label: tr.menus.security, icon: <ShieldAlert className="w-4 h-4" />, badge: totalRedAlerts },
    { id: 'assistant', label: tr.menus.assistant, icon: <Bot className="w-4 h-4" /> },
    { id: 'settings', label: tr.menus.settings, icon: <Settings className="w-4 h-4" /> },
    { id: 'cms-public', label: tr.menus['cms-public'], icon: <Sparkles className="w-4 h-4 text-[#00C2A8]" /> },
    { id: 'private-vault', label: tr.menus['private-vault'], icon: <Lock className="w-4 h-4 text-amber-500" /> },
    { id: 'countries', label: tr.menus.countries, icon: <Globe className="w-4 h-4 text-[#071A3E]" />, badge: Object.values(countryStatuses).filter((st) => st === 'VIEW_ONLY' || st === 'BLOCKED_TOTAL').length },
    { id: 'hierarchy-staff', label: tr.menus['hierarchy-staff'], icon: <Users className="w-4 h-4 text-[#00C2A8]" /> },
    { id: 'identity-checks', label: tr.menus['identity-checks'], icon: <FileCheck2 className="w-4 h-4 text-[#FFC107]" /> },
    {
      id: 'boss-alerts',
      label: tr.menus['boss-alerts'],
      icon: <ShieldAlert className="w-4 h-4 text-red-500" />,
      badge: bossAlertsData?.alerts.filter((a) => !a.blocked).length || 0,
    },
    {
      id: 'backups',
      label: tr.menus.backups,
      icon: <Archive className="w-4 h-4 text-[#00C2A8]" />,
      badge: backupMeta?.backups.length || 0,
    },
  ];

  const reportWhatsappSummary = dailyReport
    ? lang === 'en'
      ? `NAYOPRO Daily Report (${dailyReport.dateLabel}):\n- Clients helped: ${dailyReport.summaryCounts.clientsHelped}\n- Quotes accepted: ${dailyReport.summaryCounts.quotesAccepted}\n- Missing services: ${dailyReport.summaryCounts.missingServicesCount}\n- Open SOS: ${openSosCount}\n- Total revenue: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
      : lang === 'ln'
        ? `Lapolo ya Mokolo NAYOPRO (${dailyReport.dateLabel}) :\n- Clients basungami : ${dailyReport.summaryCounts.clientsHelped}\n- Devis endimami : ${dailyReport.summaryCounts.quotesAccepted}\n- Misala ezangi : ${dailyReport.summaryCounts.missingServicesCount}\n- SOS efungwami : ${openSosCount}\n- Mbongo ekoti : ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
        : lang === 'sw'
          ? `Ripoti ya Kila Siku NAYOPRO (${dailyReport.dateLabel}):\n- Wateja waliosaidiwa: ${dailyReport.summaryCounts.clientsHelped}\n- Makisio yaliyokubaliwa: ${dailyReport.summaryCounts.quotesAccepted}\n- Huduma zisizopo: ${dailyReport.summaryCounts.missingServicesCount}\n- SOS wazi: ${openSosCount}\n- Jumla ya mapato: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
          : lang === 'pt'
            ? `Relatório Diário NAYOPRO (${dailyReport.dateLabel}):\n- Clientes ajudados: ${dailyReport.summaryCounts.clientsHelped}\n- Orçamentos aceites: ${dailyReport.summaryCounts.quotesAccepted}\n- Serviços em falta: ${dailyReport.summaryCounts.missingServicesCount}\n- SOS abertos: ${openSosCount}\n- Receita total: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
            : lang === 'es'
              ? `Informe Diario NAYOPRO (${dailyReport.dateLabel}):\n- Clientes ayudados: ${dailyReport.summaryCounts.clientsHelped}\n- Presupuestos aceptados: ${dailyReport.summaryCounts.quotesAccepted}\n- Servicios faltantes: ${dailyReport.summaryCounts.missingServicesCount}\n- SOS abiertos: ${openSosCount}\n- Ingresos totales: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
              : `Rapport Quotidien NAYOPRO (${dailyReport.dateLabel}) :\n- Clients aidés : ${dailyReport.summaryCounts.clientsHelped}\n- Devis acceptés : ${dailyReport.summaryCounts.quotesAccepted}\n- Services manquants : ${dailyReport.summaryCounts.missingServicesCount}\n- SOS ouverts : ${openSosCount}\n- Revenus totaux : ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
    : '';

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 pb-24 space-y-5">
      {/* BARRE DE NAVIGATION ADMIN HAUT : ACCUEIL, EXPERT, MARCHÉ, CIEL OUVERT, PROFIL, INSCRIRE, BUREAU, TV */}
      <div className="bg-[#071A3E] text-white rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 border border-slate-800 shadow-xl">
        <div className="flex items-center gap-2">
          <span className="font-display font-black text-xs sm:text-sm text-[#FFC107]">NAYOPRO ADMIN</span>
          <span className="text-[11px] text-slate-300 hidden sm:inline">({ADMIN_FOUNDER_EMAIL})</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => (onOpenSitePage ? onOpenSitePage('home') : void onEnterClientMode?.({ tab: 'home' }))}
            className="px-3 py-1.5 rounded-xl bg-[#1490A8] text-white hover:opacity-90 flex items-center gap-1 transition-colors shadow-xs"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Page Accueil</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInscrireShortcutRole('CLIENT');
              setInscrireShortcutTick((t) => t + 1);
              setMenu('founder');
            }}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] font-black flex items-center gap-1 transition-colors shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>INSCRIRE</span>
          </button>
          <button
            type="button"
            onClick={() => setMenu('founder')}
            className={`px-3 py-1.5 rounded-xl transition-colors font-black flex items-center gap-1 shadow-xs ${
              menu === 'founder'
                ? 'bg-[#FFC107] text-[#071A3E]'
                : 'bg-gradient-to-r from-amber-500 to-amber-400 text-[#071A3E] hover:from-amber-400 hover:to-amber-300'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Admin Fondateur</span>
          </button>
          <button
            type="button"
            onClick={() => setMenu('hierarchy-staff')}
            className={`px-3 py-1.5 rounded-xl transition-colors font-black flex items-center gap-1 ${
              menu === 'hierarchy-staff' ? 'bg-[#00C2A8] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Employés</span>
          </button>
          <button
            type="button"
            onClick={() => setMenu('identity-checks')}
            className={`px-3 py-1.5 rounded-xl transition-colors font-black flex items-center gap-1 ${
              menu === 'identity-checks' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-[#FFC107] hover:bg-white/20'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Identités</span>
          </button>
          <button
            type="button"
            onClick={() => (onOpenSitePage ? onOpenSitePage('experts') : setMenu('members'))}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'members' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Page Expert
          </button>
          <button
            type="button"
            onClick={() => (onOpenSitePage ? onOpenSitePage('market') : setMenu('orders-market'))}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'orders-market' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Page Marché
          </button>
          {onOpenSitePage && (
            <>
              <button
                type="button"
                onClick={() => onOpenSitePage('ciel-ouvert')}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-[#FFC107] hover:bg-amber-500/30 transition-colors"
              >
                Ciel Ouvert
              </button>
              <button
                type="button"
                onClick={() => onOpenSitePage('profile')}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                Page Profil
              </button>
              <button
                type="button"
                onClick={() => onOpenSitePage('wallet')}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                Wallet
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setMenu('dashboard')}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'dashboard' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Bureau
          </button>
          <button
            type="button"
            onClick={() => setMenu('ads')}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'ads' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Panneau
          </button>
          <button
            type="button"
            onClick={() => (onOpenStandbyTv ? onOpenStandbyTv() : void onEnterClientMode?.({ openStandby: true }))}
            className="px-3 py-1.5 rounded-xl bg-purple-600 text-white hover:bg-purple-700 flex items-center gap-1 transition-colors shadow-xs"
          >
            <Moon className="w-3.5 h-3.5" />
            <span>TV</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-1.5 rounded-xl bg-red-600 text-white hover:bg-red-700 flex items-center gap-1 transition-colors shadow-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>

      {/* EN-TÊTE COMPTE ADMINISTRATEUR NAYOPRO + 4 LANGUES + CLOCHE TEMPS RÉEL */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-slate-800 relative">
        <div>
          <p className="text-xs font-extrabold text-[#00C2A8] flex items-center gap-1.5 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            {tr.badge}
          </p>
          <h1 className="font-display font-extrabold text-xl sm:text-2xl mt-1">{tr.title}</h1>
          <p className="text-xs text-slate-300 mt-1">{tr.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {/* Sélecteur Langue FR | LN | EN */}
          <div className="inline-flex items-center bg-white/10 rounded-xl p-1 gap-0.5">
            {SITE_LANGUAGES.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => setLang(opt.code)}
                title={opt.label}
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${
                  lang === opt.code ? 'bg-[#00C2A8] text-[#071A3E]' : 'text-white/80 hover:text-white'
                }`}
              >
                <span aria-hidden="true">{opt.flag}</span>
                <span>{opt.short}</span>
              </button>
            ))}
          </div>

          {/* Cloche Notifications persistantes (effacée seulement au clic) */}
          <div className="relative">
            <button
              type="button"
              onClick={handleToggleBell}
              aria-label={tx(lang, 'Notifications en temps réel', 'Biyebisi na ntango ya solo', 'Real-time notifications', 'Arifa za moja kwa moja')}
              className="relative inline-flex items-center justify-center min-w-[40px] min-h-[38px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <Bell className="w-4 h-4" />
              {totalUnreadBell > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {totalUnreadBell}
                </span>
              )}
            </button>
            {bellOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-4 z-40 space-y-2.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
                  <strong className="text-[#071A3E]">{tx(lang, 'Notifications Temps Réel', 'Biyebisi ya Sikoyo', 'Real-time Notifications', 'Arifa za Moja kwa Moja')}</strong>
                  <div className="flex items-center gap-2">
                    {unreadNotificationsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkNotificationsRead()}
                        className="text-[10px] font-extrabold text-[#00C2A8] hover:underline"
                      >
                        Tout marquer lu
                      </button>
                    )}
                    <button type="button" onClick={() => setBellOpen(false)} className="text-slate-400">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] pb-1">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
                    Admin : Actif
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      data.notificationChannels?.emailConfigured
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Email : {data.notificationChannels?.emailConfigured ? 'Configuré' : 'Non configuré'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      data.notificationChannels?.whatsappConfigured
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    WhatsApp API : {data.notificationChannels?.whatsappConfigured ? 'Configuré' : 'Non configuré'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('members');
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Membres', 'Bato', 'Members', 'Wanachama')}</span>
                    <strong className="font-mono-num text-[#00C2A8]">+{bellSnapshot.users}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('members');
                      setShowIncompleteDrafts(true);
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-amber-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Incomplets', 'Esili te', 'Drafts', 'Rasimu')}</span>
                    <strong className="font-mono-num text-amber-600">
                      {bellSnapshot.drafts > 0 ? `+${bellSnapshot.drafts}` : data.registrationDrafts?.length || 0}
                    </strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('assistant');
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Contacts', 'Contacts', 'Contacts', 'Mawasiliano')}</span>
                    <strong className="font-mono-num text-[#071A3E]">{newContactMessagesCount}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('demandes-photo');
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Photo Probl.', 'Photo', 'Photo Req.', 'Maombi')}</span>
                    <strong className="font-mono-num text-[#071A3E]">
                      {bellSnapshot.problems > 0 ? `+${bellSnapshot.problems}` : openProblemsCount}
                    </strong>
                  </button>
                </div>
                {(data.adminNotifications || []).length > 0 && (
                  <div className="border-t border-slate-100 pt-2 space-y-1.5 max-h-60 overflow-y-auto">
                    {(data.adminNotifications || []).slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (!n.read) void handleMarkNotificationsRead(n.id);
                          setMenu(n.targetMenu);
                          setBellOpen(false);
                        }}
                        className={`w-full text-left p-2 rounded-xl border transition-colors ${
                          n.read
                            ? 'bg-slate-50/70 border-slate-100 text-slate-600'
                            : 'bg-emerald-50/70 border-emerald-200 text-[#071A3E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[9px] font-black">
                            {n.type}
                          </span>
                          <span className="text-[10px] font-mono-num text-slate-500">
                            {formatDateTimeFr(n.createdAt)}
                          </span>
                        </div>
                        <p className="font-bold mt-1 leading-snug">{n.title}</p>
                        <p className="text-[11px] text-slate-600 line-clamp-2">{n.summary}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleCheckFirebaseReadiness()}
            disabled={checkingFirebaseReady}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0"
          >
            <ShieldCheck className="w-4 h-4" />
            {checkingFirebaseReady ? 'Vérification...' : 'Vérifier Firebase'}
          </button>
          <button
            type="button"
            onClick={() => void handleSyncAllToFirebase()}
            disabled={syncingFirestore}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            {syncingFirestore
              ? tx(lang, 'Synchro...', 'Ezali kotinda...', 'Syncing...', 'Inasawazisha...')
              : tx(lang, 'Synchroniser vers Firebase', 'Tinda na Firebase', 'Sync to Firebase', 'Sawazisha Firebase')}
          </button>
          <button
            type="button"
            onClick={() => void handleVerifyClientMode()}
            disabled={verifyingClient}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Eye className="w-4 h-4 text-[#FFC107]" />
            {verifyingClient
              ? tx(lang, 'Vérif...', 'Ezali kotala...', 'Checking...', 'Inakagua...')
              : tx(lang, 'Vérifier en mode Client', 'Tala lokola Client', 'Verify Client Mode', 'Kagua kama Mteja')}
          </button>
          {onEnterClientMode && (
            <button
              type="button"
              onClick={() => void handleEnterClientModeClick()}
              disabled={enteringClientMode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 shadow-sm disabled:opacity-60"
            >
              <Users className="w-4 h-4" />
              {enteringClientMode ? 'Ouverture...' : 'MODE CLIENT / COMMANDER COMME UN CLIENT'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleExportAllData()}
            disabled={exportingBackup || isLocked('dl-export-backup')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <BusyLabel
              busy={exportingBackup || isLocked('dl-export-backup')}
              label={tx(lang, 'Exporter mes données', 'Bimisa ba données', 'Export Data', 'Hamisha Data')}
              loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
              icon={<Download className="w-4 h-4" />}
            />
          </button>
          <button
            type="button"
            onClick={() => importBackupInputRef.current?.click()}
            disabled={importingBackup}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 text-[#FFC107]" />
            {tx(lang, 'Importer mes données', 'Kotisa ba données', 'Import Data', 'Ingiza Data')}
          </button>
          <input
            ref={importBackupInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              e.target.value = '';
              void handleSelectBackupFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => loadOverview(false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            {tr.refresh}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            {tr.logout}
          </button>
        </div>
      </div>

      {/* BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ] — INTERRUPTEUR MAÎTRE BOSS */}
      <div
        className={`rounded-3xl border-2 p-4 sm:p-5 transition-all shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 ${
          cielOuvertSchedule?.enabled
            ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 border-amber-300 text-[#071A3E]'
            : 'bg-slate-900 border-red-500/70 text-white'
        }`}
      >
        <div className="flex items-start sm:items-center gap-3.5">
          <div
            className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow ${
              cielOuvertSchedule?.enabled
                ? 'bg-[#071A3E] text-[#FFC107] ring-2 ring-amber-300'
                : 'bg-red-500/20 text-red-400 border border-red-500/40'
            }`}
          >
            <Radio className={`w-6 h-6 ${cielOuvertSchedule?.enabled ? 'animate-pulse' : ''}`} />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[11px] sm:text-xs font-black tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-[#071A3E] text-[#FFC107]">
                BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ]
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wide ${
                  cielOuvertSchedule?.enabled ? 'bg-emerald-600 text-white shadow-sm' : 'bg-red-600 text-white shadow-sm'
                }`}
              >
                {cielOuvertSchedule?.enabled ? '● MARCHÉ ACTIVÉ' : '○ MARCHÉ DÉSACTIVÉ'}
              </span>
            </div>
            <h3 className="font-display font-black text-lg sm:text-xl mt-1.5 leading-tight">
              {cielOuvertSchedule?.enabled
                ? 'MARCHÉ CIEL OUVERT : ACTIVÉ — Programmation Automatique en vigueur'
                : 'MARCHÉ CIEL OUVERT : DÉSACTIVÉ — Marché coupé pour tous les clients'}
            </h3>
            <p
              className={`text-xs mt-0.5 font-bold ${
                cielOuvertSchedule?.enabled ? 'text-[#071A3E]/90' : 'text-slate-300'
              }`}
            >
              {cielOuvertSchedule?.enabled
                ? `Horaires programmés : ${cielOuvertSchedule.dailyStartTime} → ${cielOuvertSchedule.dailyEndTime} (Kinshasa UTC+1) · Bande dorée et Tables visibles aux heures prévues`
                : 'Interrupteur Général Coupé : aucun bandeau, aucun bouton ENTRER chez les clients même pendant les heures programmées'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={togglingCielOuvert}
            onClick={handleToggleCielOuvertMaster}
            className={`min-h-[48px] px-6 py-3 rounded-2xl text-xs sm:text-sm font-black shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 ${
              cielOuvertSchedule?.enabled
                ? 'bg-[#071A3E] hover:bg-black text-white hover:text-red-300'
                : 'bg-emerald-500 hover:bg-emerald-400 text-[#071A3E]'
            }`}
          >
            {togglingCielOuvert ? (
              <RefreshCw className="w-4 h-4 animate-spin" />
            ) : cielOuvertSchedule?.enabled ? (
              <>
                <Power className="w-4 h-4 text-red-400" />
                <span>DÉSACTIVER LE MARCHÉ</span>
              </>
            ) : (
              <>
                <Radio className="w-4 h-4 text-[#071A3E]" />
                <span>ACTIVER LE MARCHÉ</span>
              </>
            )}
          </button>
          {onOpenSitePage && (
            <button
              type="button"
              onClick={() => onOpenSitePage('ciel-ouvert')}
              className={`min-h-[48px] px-4 py-3 rounded-2xl text-xs font-black shadow border transition-colors ${
                cielOuvertSchedule?.enabled
                  ? 'bg-white hover:bg-slate-100 text-[#071A3E] border-amber-300'
                  : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
              }`}
            >
              Ouvrir Ciel Ouvert
            </button>
          )}
        </div>
      </div>

      {/* MODIFIER MARCHÉ CIEL OUVERT (PRIX 4 FORMULES + MONNAIES + HEURES + LIMITES + BANDEAU + COMMISSION) */}
      <BossCielOuvertEditor
        defaultExpanded={false}
        onSaved={(nextSchedule) => {
          setCielOuvertSchedule(nextSchedule);
          setActionNotice(
            `MODIFIER MARCHÉ CIEL OUVERT : enregistré (${nextSchedule.dailyStartTime} → ${nextSchedule.dailyEndTime} Kinshasa · ${nextSchedule.priceCurrency || 'USD'} · Comm: ${nextSchedule.commissionPercent ?? 0}%).`
          );
        }}
      />

      {/* BARRE DE RECHERCHE GLOBALE */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder={tr.searchPlaceholder}
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-300 text-sm focus:border-[#00C2A8] focus:outline-none"
          />
        </div>
        {globalSearch && (
          <button
            type="button"
            onClick={() => setGlobalSearch('')}
            className="px-3.5 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 whitespace-nowrap shrink-0"
          >
            {tx(lang, 'Effacer', 'Longola', 'Clear', 'Futa')}
          </button>
        )}
      </div>

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-400 text-xs font-bold text-red-800 flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')} className="text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-400 text-xs font-bold text-emerald-900 flex items-center justify-between gap-3">
          <span>{actionNotice}</span>
          <button type="button" onClick={() => setActionNotice(null)} aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')} className="text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {clientVerifyReport && (
        <div className="p-4 rounded-2xl bg-[#071A3E] text-white text-xs space-y-3 border-2 border-[#00C2A8]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-[#00C2A8]">
              {tx(lang, `Contrôle Mode Client Firestore (${clientVerifyReport.checkedAtHeure}) — Vue exacte côté Client`, `Botali Mode Client Firestore (${clientVerifyReport.checkedAtHeure}) — Ndenge Client amonaka`, `Firestore Client Mode Check (${clientVerifyReport.checkedAtHeure}) — Exact Client View`, `Ukaguzi wa Hali ya Mteja (${clientVerifyReport.checkedAtHeure})`)}
            </span>
            <button type="button" onClick={() => setClientVerifyReport(null)} className="text-white/70 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Campagnes actives', 'Ba pubs ezali kosala', 'Active campaigns', 'Kampeni hai')}</p>
              <p className="font-mono-num font-extrabold text-base">{clientVerifyReport.ads.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Partenaires actifs', 'Baninga bazali kosala', 'Active partners', 'Washirika hai')}</p>
              <p className="font-mono-num font-extrabold text-base">{clientVerifyReport.partners.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Produits en stock', 'Biloko na stock', 'Products in stock', 'Bidhaa zilizopo')}</p>
              <p className="font-mono-num font-extrabold text-base">{clientVerifyReport.products.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Experts 3-5★', 'Ba Experts 3-5★', 'Experts 3-5★', 'Wataalam 3-5★')}</p>
              <p className="font-mono-num font-extrabold text-base">{clientVerifyReport.featuredExperts.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Entreprises actives', 'Ba Entreprises ya solo', 'Active companies', 'Kampuni hai')}</p>
              <p className="font-mono-num font-extrabold text-base">{clientVerifyReport.companies.length}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white text-[#071A3E] p-3 sm:p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display font-extrabold text-xs sm:text-sm text-[#071A3E]">
                {tx(lang, 'Rendu EXACT côté Client (Panneau Publicitaire depuis Firestore)', 'Ndenge Client amonaka (Panneau Pub uta Firestore)', 'EXACT Client View (Billboard Panel from Firestore)', 'Mwonekano halisi wa Mteja')}
              </p>
              <span className="text-[10px] font-bold text-slate-600">
                {tx(lang, 'Lecture en direct : panneau_publicitaire + campagnes_publicitaires', 'Botangi ya sikoyo : panneau_publicitaire + campagnes_publicitaires', 'Live read: panneau_publicitaire + campagnes_publicitaires', 'Usomaji wa moja kwa moja')}
              </span>
            </div>
            <BillboardPanel ads={clientVerifyReport.ads} />
          </div>
        </div>
      )}

      {/* NAVIGATION 13 MENUS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {MENUS.map((m) => {
          const active = menu === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMenu(m.id)}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 border transition-colors ${
                active
                  ? 'bg-[#071A3E] text-white border-[#071A3E]'
                  : 'bg-white text-[#071A3E] border-slate-200 hover:border-[#00C2A8]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <span className={active ? 'text-[#00C2A8]' : 'text-[#071A3E]'}>{m.icon}</span>
                <span className="truncate">{m.label}</span>
              </span>
              {typeof m.badge === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono-num text-[10px] shrink-0 ${
                    (m.id === 'security' || m.id === 'demandes-photo') && m.badge > 0
                      ? 'bg-red-600 text-white'
                      : active
                        ? 'bg-[#00C2A8] text-[#071A3E]'
                        : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {m.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {menu !== 'founder' && menu !== 'dashboard' && (
        <div className="bg-[#071A3E]/5 border-2 border-[#071A3E]/20 rounded-2xl p-3 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex items-center gap-2 shrink-0">
            <span className="w-8 h-8 rounded-xl bg-[#071A3E] text-[#FFC107] flex items-center justify-center">
              <Search className="w-4 h-4" />
            </span>
            <div>
              <p className="text-[10px] font-black uppercase text-[#00C2A8]">Loupe de section</p>
              <p className="text-xs font-extrabold text-[#071A3E]">{tr.menus[menu]}</p>
            </div>
          </div>
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#071A3E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => setGlobalSearch(e.target.value)}
              placeholder={`Taper nom, numéro, entreprise, référence dans ${tr.menus[menu]}...`}
              className="w-full h-10 pl-9 pr-4 rounded-xl bg-white border border-slate-300 text-xs font-bold text-[#071A3E] focus:border-[#00C2A8] focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {globalSearch && (
              <button
                type="button"
                onClick={() => setGlobalSearch('')}
                className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-[11px] font-black text-slate-700 hover:bg-slate-100"
              >
                Effacer
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setInscrireShortcutRole('CLIENT');
                setInscrireShortcutTick((t) => t + 1);
                setMenu('founder');
              }}
              className="px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black inline-flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" /> Inscrire / Écrire
            </button>
          </div>
        </div>
      )}

      {menu === 'founder' && (
        <FounderAdminPanel
          ads={mergedAdminAds}
          users={data?.users || []}
          providers={data?.providers || []}
          materialOrders={data?.materialOrders || []}
          onDeleteAd={handleDeleteAd}
          onDataChanged={onDataChanged}
          onOpenSitePage={onOpenSitePage}
          onOpenStandbyTv={onOpenStandbyTv || (() => void onEnterClientMode?.({ openStandby: true }))}
          externalOpenInscrireTick={inscrireShortcutTick}
          externalInscrireRole={inscrireShortcutRole}
        />
      )}

      {/* ================================================================ */}
      {/* MENU 1 : TABLEAU DE BORD (10 KPIS + ALERTES CONTRATS + GRAPHIQUES + DEVISES) */}
      {/* ================================================================ */}
      {menu === 'dashboard' && (
        <div className="space-y-5">
          {/* PANNEAU ADMIN FONDATEUR - NAYOPRO EN DIRECT */}
          <FounderAdminPanel
            ads={mergedAdminAds}
            users={data?.users || []}
            providers={data?.providers || []}
            materialOrders={data?.materialOrders || []}
            onDeleteAd={handleDeleteAd}
            onDataChanged={onDataChanged}
            onOpenSitePage={onOpenSitePage}
            onOpenStandbyTv={onOpenStandbyTv || (() => void onEnterClientMode?.({ openStandby: true }))}
            externalOpenInscrireTick={inscrireShortcutTick}
            externalInscrireRole={inscrireShortcutRole}
          />

          {/* COMPTEUR DE VISITES — TOUT EN HAUT DU TABLEAU DE BORD (ADMIN UNIQUEMENT) */}
          <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Visites du Site (Admin Uniquement)', 'Botali ba Visites (Admin kaka)', 'Site Visits (Admin Only)', 'Ziara za Tovuti (Admin Pekee)')}
                </p>
                <h2 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Compteur de Visiteurs Réel NAYOPRO', 'Motango ya Bato ya Solo NAYOPRO', 'NAYOPRO Live Visitor Counter', 'Kihesabu Halisi cha Wageni NAYOPRO')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMenu('visitors')}
                className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold"
              >
                {tx(lang, 'Détails Visites →', 'Détails ba Visites →', 'Visit Details →', 'Maelezo ya Ziara →')}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white border border-[#071A3E]">
                <p className="text-xs font-bold text-[#00C2A8]">{tx(lang, "Visites Aujourd'hui", 'Visites Lelo', 'Visits Today', 'Ziara Leo')}</p>
                <p className="font-mono-num font-extrabold text-3xl mt-1">{effectiveVisitorStats.today}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Cette Semaine', 'Visites Poso oyo', 'Visits This Week', 'Ziara Wiki Hii')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisWeek}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Ce Mois', 'Visites Sanza oyo', 'Visits This Month', 'Ziara Mwezi Huu')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisMonth}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8]">
                <p className="text-xs font-bold text-[#071A3E]">{tx(lang, 'Visites Totales', 'Visites Nyonso', 'Total Visits', 'Jumla ya Ziara')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.total}</p>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display font-bold text-xs text-[#071A3E]">
                  {tx(lang, 'Visites par jour (7 derniers jours)', 'Visites na mokolo (mikolo 7 ya suka)', 'Daily Visits (Last 7 Days)', 'Ziara kwa siku (Siku 7 zilizopita)')}
                </h3>
                <span className="text-[11px] font-mono-num font-bold text-[#00C2A8]">
                  {tx(lang, '7j :', 'Mikolo 7 :', '7d:', 'Siku 7:')} {effectiveVisitorStats.thisWeek}
                </span>
              </div>
              <div className="h-32 flex items-end gap-2 pt-2">
                {effectiveVisitorStats.last7Days.map((pt) => {
                  const pct = pt.count > 0 ? Math.max(10, Math.round((pt.count / maxDailyVisitors) * 100)) : 4;
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">{pt.count}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[38px] rounded-t-lg transition-all ${
                          pt.count > 0 ? 'bg-[#071A3E]' : 'bg-slate-200'
                        }`}
                      />
                      <span className="text-[10px] font-mono-num text-slate-500">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {((data.partnerExpiryAlerts && data.partnerExpiryAlerts.length > 0) ||
            (data.machineryExpiryAlerts && data.machineryExpiryAlerts.length > 0)) && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2 text-xs">
              <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                {tx(lang, 'Alertes Contrats & Locations (Action Fondateur requise)', 'Likebisi ya Ba Contrats & Locations (Tala)', 'Contract & Rental Alerts (Admin Action Required)', 'Arifa za Mikataba na Ukodishaji')}
              </p>
              <div className="space-y-1.5">
                {(data.partnerExpiryAlerts || []).map((a) => (
                  <div key={a.partnerId} className="flex flex-wrap items-center justify-between gap-2 bg-white/80 rounded-xl px-3 py-2 border border-amber-200">
                    <span className="font-bold text-[#071A3E]">{a.message}</span>
                    <button
                      type="button"
                      onClick={() => setMenu('partenaires')}
                      className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#00C2A8] font-extrabold text-[11px]"
                    >
                      {tx(lang, 'Gérer Partenaires', 'Bokambi Baninga', 'Manage Partners', 'Simamia Washirika')}
                    </button>
                  </div>
                ))}
                {(data.machineryExpiryAlerts || []).map((mAlert) => (
                  <div key={mAlert.rentalId} className="flex flex-wrap items-center justify-between gap-2 bg-white/80 rounded-xl px-3 py-2 border border-amber-200">
                    <span className="font-bold text-[#071A3E]">{mAlert.message} ({mAlert.rentalNumber})</span>
                    <button
                      type="button"
                      onClick={() => setMenu('machinery')}
                      className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#00C2A8] font-extrabold text-[11px]"
                    >
                      {tx(lang, 'Voir Engins', 'Tala Ba Engins', 'View Machinery', 'Tazama Mitambo')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* 10 CHIFFRES EN TEMPS RÉEL */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: tx(lang, 'Total Clients', 'Ba Clients Nyonso', 'Total Clients', 'Wateja Wote'), val: stats.totalClients, accent: false },
              {
                label: tx(lang, 'Total Experts', 'Ba Experts Nyonso', 'Total Experts', 'Wataalam Wote'),
                val: data.providers.filter((p) => p.accountCategory === 'EXPERT').length,
                accent: false,
              },
              {
                label: tx(lang, 'Total Vendeurs', 'Bateki Nyonso', 'Total Sellers', 'Wauzaji Wote'),
                val: data.providers.filter((p) => p.accountCategory === 'VENDEUR').length,
                accent: false,
              },
              { label: tx(lang, 'Total Postulants CV', 'Basɛngi Mosala CV', 'Total CV Applicants', 'Waombaji Kazi'), val: stats.activeCvsCount ?? 0, accent: false },
              { label: tx(lang, "Devis aujourd'hui", 'Ba Devis lelo', 'Quotes Today', 'Nukuu Leo'), val: stats.totalQuotesToday ?? 0, accent: false },
              { label: tx(lang, "Factures aujourd'hui", 'Ba Factures lelo', 'Invoices Today', 'Ankara Leo'), val: stats.totalInvoicesToday ?? 0, accent: false },
              {
                label: tx(lang, 'Argent total encaissé', 'Mbongo nyonso ekoti', 'Total Revenue Collected', 'Jumla ya Mapato'),
                val: formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF'),
                accent: true,
              },
              { label: tx(lang, 'Pubs actives', 'Ba Pubs ezali kosala', 'Active Ads', 'Matangazo Hai'), val: activeAdsCount, accent: false },
              { label: tx(lang, 'SOS en cours', 'SOS ya sikoyo', 'Active SOS', 'SOS Zinazoendelea'), val: openSosCount, alert: openSosCount > 0 },
              { label: tx(lang, "Nouveaux aujourd'hui", 'Bato ya sika lelo', 'New Today', 'Wapya Leo'), val: stats.newTodayCount ?? 0, accent: false },
            ].map((k) => (
              <div
                key={k.label}
                className={`rounded-2xl border p-4 shadow-sm ${
                  k.alert
                    ? 'bg-red-50 border-red-300'
                    : k.accent
                      ? 'bg-[#00C2A8]/15 border-[#00C2A8]'
                      : 'bg-white border-slate-200'
                }`}
              >
                <p className="text-[11px] font-bold text-slate-600">{k.label}</p>
                <p
                  className={`font-mono-num font-extrabold text-xl mt-1 ${
                    k.alert ? 'text-red-700' : 'text-[#071A3E]'
                  }`}
                >
                  {k.val}
                </p>
              </div>
            ))}
          </div>

          {/* RÉCEPTION AUTOMATIQUE CLIENTS (6 FLUX EN DIRECT + NOTIFICATIONS ADMIN) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  Gestion Automatique Clients &amp; Notifications
                </p>
                <h2 className="font-display font-bold text-base text-[#071A3E]">
                  6 Flux Clients Enregistrés Automatiquement (Sans Copier-Coller)
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                  Interne Admin : Actif
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    data.notificationChannels?.emailConfigured
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Email Resend : {data.notificationChannels?.emailConfigured ? 'Configuré' : 'Non configuré'}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    data.notificationChannels?.whatsappConfigured
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  WhatsApp API : {data.notificationChannels?.whatsappConfigured ? 'Configuré' : 'Non configuré'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              {[
                { label: 'Inscriptions', count: nonAdminUsers.length, menuTarget: 'members' as const },
                { label: 'Commandes', count: (data.materialOrders || []).length, menuTarget: 'orders-market' as const },
                { label: 'Devis', count: (data.quotes || []).length, menuTarget: 'quotes' as const },
                {
                  label: 'Réservations Engins',
                  count:
                    (data.machineryRentals || []).length +
                    (data.waitingDemands || []).filter((d) => d.service.startsWith('Location Engin :')).length,
                  menuTarget: 'machinery' as const,
                },
                {
                  label: 'Contacts Directs',
                  count: (data.contactMessages || []).length,
                  badge: newContactMessagesCount > 0 ? `${newContactMessagesCount} nouveau(x)` : undefined,
                  menuTarget: 'assistant' as const,
                },
                {
                  label: 'Demandes Clients',
                  count:
                    (data.problemRequests || []).length +
                    (data.waitingDemands || []).length +
                    firestoreDemandes.length,
                  menuTarget: 'demandes-photo' as const,
                },
              ].map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => setMenu(card.menuTarget)}
                  className="text-left rounded-xl border border-slate-200 hover:border-[#00C2A8] bg-slate-50/70 p-3 transition-colors"
                >
                  <p className="text-[11px] font-bold text-slate-600">{card.label}</p>
                  <p className="font-mono-num font-extrabold text-xl text-[#071A3E] mt-1">{card.count}</p>
                  {card.badge && (
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
                      {card.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {(data.adminNotifications || []).length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#071A3E]">
                    Dernières Alertes Clients ({unreadNotificationsList.length} non lue(s))
                  </span>
                  {unreadNotificationsList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkNotificationsRead()}
                      className="text-[11px] font-bold text-[#00C2A8] hover:underline"
                    >
                      Tout marquer lu
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {(data.adminNotifications || []).slice(0, 6).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.read) void handleMarkNotificationsRead(n.id);
                        setMenu(n.targetMenu);
                      }}
                      className={`text-left rounded-xl border p-2.5 transition-colors ${
                        n.read
                          ? 'bg-slate-50/60 border-slate-200'
                          : 'bg-emerald-50/70 border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                          {n.type}
                        </span>
                        <span className="text-[10px] font-mono-num text-slate-500">
                          {formatDateTimeFr(n.createdAt)}
                        </span>
                      </div>
                      <p className="font-bold text-[#071A3E] mt-1">{n.title}</p>
                      <p className="text-slate-600 text-[11px] line-clamp-1">{n.summary}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* GRAPHIQUES : INSCRIPTIONS PAR JOUR & DEVIS PAR JOUR */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Inscriptions par jour (7 derniers jours)', 'Bakomi na mokolo (mikolo 7)', 'Daily Signups (Last 7 Days)', 'Usajili kwa Siku (Siku 7)')}
                </h2>
                <span className="text-[11px] font-mono-num font-bold text-[#00C2A8]">
                  Total: {(data.dailySeries || []).reduce((s, d) => s + d.inscriptions, 0)}
                </span>
              </div>
              <div className="h-40 flex items-end gap-2 pt-2">
                {(data.dailySeries || []).map((pt) => {
                  const pct = Math.max(8, Math.round((pt.inscriptions / maxDailyReg) * 100));
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">{pt.inscriptions}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full max-w-[36px] rounded-t-lg bg-[#00C2A8] transition-all"
                      />
                      <span className="text-[10px] font-mono-num text-slate-500">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Devis par jour (7 derniers jours)', 'Ba Devis na mokolo (mikolo 7)', 'Daily Quotes (Last 7 Days)', 'Nukuu kwa Siku (Siku 7)')}
                </h2>
                <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">
                  Total: {(data.dailySeries || []).reduce((s, d) => s + d.quotes, 0)}
                </span>
              </div>
              <div className="h-40 flex items-end gap-2 pt-2">
                {(data.dailySeries || []).map((pt) => {
                  const pct = Math.max(8, Math.round((pt.quotes / maxDailyQuotes) * 100));
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">{pt.quotes}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full max-w-[36px] rounded-t-lg bg-[#071A3E] transition-all"
                      />
                      <span className="text-[10px] font-mono-num text-slate-500">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CAISSE MULTI-DEVISES + TAUX DE CHANGE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Total encaissé en CDF', 'Nyonso ekoti na CDF', 'Total Collected (CDF)', 'Jumla katika CDF')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(stats.totalRevenueCdfOnly, 'CDF')}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Total encaissé en $', 'Nyonso ekoti na $', 'Total Collected ($)', 'Jumla katika $')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(stats.totalRevenueUsd, 'USD')}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Total encaissé en €', 'Nyonso ekoti na €', 'Total Collected (€)', 'Jumla katika €')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(stats.totalRevenueEur, 'EUR')}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleUpdateExchangeRates}
            className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
          >
            <div>
              <p className="text-xs font-extrabold text-[#071A3E] flex items-center gap-1.5">
                <ArrowRightLeft className="w-4 h-4 text-[#00C2A8]" />
                {tx(
                  lang,
                  'Taux de change (USD & EUR)',
                  'Taux ya mbongo (USD & EUR)',
                  'Exchange Rates (USD & EUR)',
                  'Viwango vya Kubadilisha (USD & EUR)'
                )}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {tx(lang, 'Abonnement 1 mois :', 'Abonnement sanza 1 :', '1-Month Subscription:', 'Usajili wa Mwezi 1:')} <strong>{formatTriple(data.subscriptionConfig.monthlyPriceCdf)}</strong>
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">1 $ = (CDF)</label>
                <input
                  type="number"
                  min={100}
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">1 € = (CDF)</label>
                <input
                  type="number"
                  min={100}
                  value={eurRateInput}
                  onChange={(e) => setEurRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num font-bold"
                />
              </div>
              <button
                type="submit"
                disabled={savingRates || isLocked('admin-save-rates')}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={savingRates || isLocked('admin-save-rates')}
                  label={tx(lang, 'Appliquer les Taux', 'Tia ba Taux', 'Apply Rates', 'Tekeleza Viwango')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                />
              </button>
            </div>
          </form>

          {/* DIFFUSION DE MESSAGE À TOUT LE MONDE (ADMIN BROADCAST) */}
          <div className="bg-[#071A3E] text-white rounded-2xl p-5 space-y-4 border border-slate-800 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">{tx(lang, 'Communication Officielle', 'Liyebo ya Leta NAYOPRO', 'Official Communication', 'Mawasiliano Rasmi')}</p>
                <h3 className="font-display font-bold text-base">{tx(lang, 'Envoyer un message à tout le monde', 'Tinda sango na bato nyonso', 'Broadcast Message to Everyone', 'Tuma Ujumbe kwa Kila Mtu')}</h3>
              </div>
              <Megaphone className="w-6 h-6 text-[#FFC107]" />
            </div>
            <form onSubmit={handleSendBroadcast} className="space-y-3">
              <textarea
                rows={3}
                required
                value={broadcastInput}
                onChange={(e) => setBroadcastInput(e.target.value)}
                placeholder={tx(lang, 'Ex: Bonjour chers experts et clients NAYOPRO, nouvelle mise à jour disponible sur nayo.pro...', 'Ndakisa: Mbote na ba experts mpe ba clients nyonso ya NAYOPRO...', 'E.g., Hello dear NAYOPRO experts and clients, new update available...', 'Mf: Habari wataalam na wateja wa NAYOPRO...')}
                className="w-full rounded-xl bg-white/10 border border-white/20 p-3 text-xs text-white placeholder-white/50 focus:outline-none focus:border-[#00C2A8]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <a
                  href={buildWhatsAppLink(
                    broadcastInput || tx(lang, "Bonjour chers membres NAYOPRO, message de l'Administrateur.", 'Mbote baninga ya NAYOPRO, sango uta Administrateur.', 'Hello NAYOPRO members, message from Admin.', 'Habari wanachama wa NAYOPRO.'),
                    "+243821338794"
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  {tx(lang, 'Diffuser via WhatsApp', 'Panzi na WhatsApp', 'Broadcast via WhatsApp', 'Tangaza kwa WhatsApp')}
                </a>
                <button
                  type="submit"
                  disabled={broadcasting || isLocked('admin-broadcast')}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold text-xs disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <BusyLabel
                    busy={broadcasting || isLocked('admin-broadcast')}
                    label={tx(lang, 'Envoyer à tout le monde', 'Tinda na bato nyonso', 'Send to Everyone', 'Tuma kwa Wote')}
                    loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')}
                    icon={<Send className="w-3.5 h-3.5" />}
                  />
                </button>
              </div>
            </form>
            {nonAdminUsers.filter((u) => Boolean(u.phone)).length > 0 && (
              <div className="pt-2 border-t border-white/15 space-y-1.5">
                <p className="text-[11px] font-bold text-slate-300">
                  {tx(lang, 'Envoi WhatsApp direct aux membres inscrits', 'Kotinda WhatsApp mbala moko na bato bakomami', 'Direct WhatsApp to registered members', 'Tuma WhatsApp moja kwa moja kwa wanachama')} ({nonAdminUsers.filter((u) => Boolean(u.phone)).length}) :
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {nonAdminUsers
                    .filter((u) => Boolean(u.phone))
                    .slice(0, 12)
                    .map((u) => (
                      <a
                        key={u.id}
                        href={buildWhatsAppLink(
                          broadcastInput.trim() || broadcastsList[0]?.message || tx(lang, `Bonjour ${u.name}, annonce officielle NAYOPRO.`, `Mbote ${u.name}, sango ya NAYOPRO.`, `Hello ${u.name}, official NAYOPRO announcement.`, `Habari ${u.name}, tangazo la NAYOPRO.`),
                          u.phone
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-emerald-600 text-[10px] font-bold text-white"
                      >
                        WhatsApp · {u.name}
                      </a>
                    ))}
                </div>
              </div>
            )}
            {broadcastsList.length > 0 && (
              <div className="pt-3 border-t border-white/15 space-y-2">
                <p className="text-[11px] font-bold text-[#00C2A8]">{tx(lang, 'Derniers messages diffusés :', 'Ba sango ya suka etindami :', 'Recent Broadcasts:', 'Matangazo ya hivi karibuni:')}</p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {broadcastsList.slice(0, 8).map((bc) => (
                    <div key={bc.id} className="bg-white/10 rounded-xl p-2.5 text-[11px] space-y-0.5">
                      <div className="flex justify-between text-slate-300 text-[10px]">
                        <span>{bc.sender}</span>
                        <span className="font-mono-num">{formatDateTimeFr(bc.createdAt)}</span>
                      </div>
                      <p className="font-medium text-white">{bc.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 17 : VISITES DU SITE (STATISTIQUES DÉTAILLÉES ADMIN UNIQUEMENT) */}
      {/* ================================================================ */}
      {menu === 'visitors' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Visites du Site (Confidentiel Admin)', 'Visites ya Site (Admin kaka)', 'Site Visits (Admin Confidential)', 'Ziara za Tovuti (Siri ya Admin)')}
                </p>
                <h2 className="font-display font-bold text-lg text-[#071A3E]">
                  {tx(lang, 'Audience Réelle & Historique Journalier NAYOPRO', 'Bato ya Solo & Istware ya Mokolo NAYOPRO', 'Real Audience & Daily History NAYOPRO', 'Watazamaji Halisi & Historia ya Siku')}
                </h2>
              </div>
              <button
                type="button"
                disabled={isLocked('refresh-visitors')}
                onClick={() =>
                  void runLocked('refresh-visitors', async () => {
                    const fresh = await fetchVisitorStats();
                    setVisitorStats(fresh);
                    loadOverview(true);
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold disabled:opacity-60"
              >
                <BusyLabel
                  busy={isLocked('refresh-visitors')}
                  label={tx(lang, 'Actualiser les Visites', 'Bongisa ba Visites', 'Refresh Visits', 'Onyesha upya Ziara')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                />
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white">
                <p className="text-xs font-bold text-[#00C2A8]">{tx(lang, "Visites Aujourd'hui", 'Visites Lelo', 'Visits Today', 'Ziara Leo')}</p>
                <p className="font-mono-num font-extrabold text-3xl mt-1">{effectiveVisitorStats.today}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Cette Semaine', 'Visites Poso oyo', 'Visits This Week', 'Ziara Wiki Hii')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisWeek}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Ce Mois', 'Visites Sanza oyo', 'Visits This Month', 'Ziara Mwezi Huu')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisMonth}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Cette Année', 'Mobu oyo', 'This Year', 'Mwaka Huu')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisYear}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8]">
                <p className="text-xs font-bold text-[#071A3E]">{tx(lang, 'Visites Totales', 'Visites Nyonso', 'Total Visits', 'Jumla ya Ziara')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.total}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <h3 className="font-display font-bold text-sm text-[#071A3E] mb-3">
                {tx(lang, 'Visites par jour (7 derniers jours)', 'Visites na mokolo (mikolo 7)', 'Daily Visits (Last 7 Days)', 'Ziara kwa Siku (Siku 7)')}
              </h3>
              <div className="h-44 flex items-end gap-3 pt-2">
                {effectiveVisitorStats.last7Days.map((pt) => {
                  const pct = pt.count > 0 ? Math.max(10, Math.round((pt.count / maxDailyVisitors) * 100)) : 4;
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-xs font-mono-num font-bold text-[#071A3E]">{pt.count}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[44px] rounded-t-lg transition-all ${
                          pt.count > 0 ? 'bg-[#00C2A8]' : 'bg-slate-200'
                        }`}
                      />
                      <span className="text-[11px] font-mono-num text-slate-600">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <h3 className="font-display font-bold text-sm text-[#071A3E] mb-2">
                {tx(lang, 'Historique Journalier', 'Istware ya Mokolo', 'Daily History', 'Historia ya Kila Siku')} ({effectiveVisitorStats.dailyLog.length})
              </h3>
              {effectiveVisitorStats.dailyLog.length === 0 ? (
                <p className="text-xs text-slate-500">{tx(lang, 'Aucune visite enregistrée pour le moment.', 'Visite moko te sikoyo.', 'No visits recorded yet.', 'Hakuna ziara zilizorekodiwa bado.')}</p>
              ) : (
                <div className="overflow-x-auto max-h-72 border border-slate-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 text-left font-bold">{tx(lang, 'Date', 'Mokolo', 'Date', 'Tarehe')}</th>
                        <th className="py-2.5 px-4 text-right font-bold">{tx(lang, 'Nombre de visites', 'Motango ya visites', 'Visit Count', 'Idadi ya Ziara')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...effectiveVisitorStats.dailyLog].reverse().map((row) => (
                        <tr key={row.date}>
                          <td className="py-2.5 px-4 font-mono-num font-semibold text-[#071A3E]">{row.date}</td>
                          <td className="py-2.5 px-4 text-right font-mono-num font-extrabold text-[#00C2A8]">{row.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <AdminSecurityBansPanel onDataChanged={onDataChanged} />
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 2 : TOUS LES MEMBRES + DRAFTS INCOMPLETS + DATE FILTERS + ACTIONS */}
      {/* ================================================================ */}
      {menu === 'members' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'TOUS', label: tx(lang, 'TOUS', 'NYONSO', 'ALL', 'ZOTE') },
                  { id: 'CLIENTS', label: tx(lang, 'CLIENTS', 'BA CLIENTS', 'CLIENTS', 'WATEJA') },
                  { id: 'EXPERTS', label: tx(lang, 'EXPERTS', 'BA EXPERTS', 'EXPERTS', 'WATAALAM') },
                  { id: 'VENDEURS', label: tx(lang, 'VENDEURS', 'BATEKI', 'SELLERS', 'WAUZAJI') },
                  { id: 'FOURNISSEURS', label: tx(lang, 'FOURNISSEURS', 'BAFournisseurs', 'SUPPLIERS', 'WASAMBAZAJI') },
                  { id: 'POSTULANTS', label: tx(lang, 'POSTULANTS / CV', 'BASƐNGI MOSALA', 'APPLICANTS / CV', 'WAOMBAJI / CV') },
                  { id: 'ENTREPRISES', label: tx(lang, 'ENTREPRISES', 'BA ENTREPRISES', 'COMPANIES', 'KAMPUNI') },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setMemberTab(t.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                    memberTab === t.id
                      ? 'bg-[#071A3E] text-white'
                      : 'bg-white border border-slate-200 text-[#071A3E] hover:border-[#00C2A8]'
                  }`}
                >
                  <span>{t.label}</span>
                  <span className="px-1.5 py-0.5 rounded bg-black/10 font-mono-num text-[10px]">
                    {memberCountsByTab[t.id]}
                  </span>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl bg-white border border-slate-200 p-1 gap-1">
                {(['TODAY', 'YESTERDAY', 'WEEK', 'ALL'] as const).map((df) => (
                  <button
                    key={df}
                    type="button"
                    onClick={() => setMemberDateFilter(df)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold whitespace-nowrap ${
                      memberDateFilter === df ? 'bg-[#00C2A8] text-[#071A3E]' : 'text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    {tr.dateFilters[df]}
                  </button>
                ))}
              </div>
              <select
                value={memberStatusFilter}
                onChange={(e) => setMemberStatusFilter(e.target.value as typeof memberStatusFilter)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="ALL">{tx(lang, 'Tous statuts', 'Ba statuts nyonso', 'All statuses', 'Hali zote')}</option>
                <option value="ACTIF">{tx(lang, 'ACTIF', 'EZALI KOSALA', 'ACTIVE', 'HAI')}</option>
                <option value="EN ATTENTE">{tx(lang, 'EN ATTENTE', 'EKOZELA', 'PENDING', 'INASUBIRI')}</option>
                <option value="SIGNALÉ">{tx(lang, 'SIGNALÉ', 'EFUNDAMI', 'REPORTED', 'IMERIPOTIWA')}</option>
                <option value="BLOQUÉ">{tx(lang, 'BLOQUÉ', 'EKANGAMI', 'BLOCKED', 'IMEFUNGWA')}</option>
              </select>
              <select
                value={memberProvinceFilter}
                onChange={(e) => setMemberProvinceFilter(e.target.value)}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold"
              >
                <option value="ALL">{tx(lang, 'Toutes provinces', 'Provinces nyonso', 'All provinces', 'Mikoa yote')}</option>
                {DRC_PROVINCES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={isLocked('dl-members-csv')}
                onClick={() =>
                  void runLocked(
                    'dl-members-csv',
                    () => {
                      exportMembersCsv(filteredMembers);
                    },
                    { minSpinnerMs: 280 }
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={isLocked('dl-members-csv')}
                  label={tx(lang, `EXPORTER (${filteredMembers.length})`, `BIMISA (${filteredMembers.length})`, `EXPORT (${filteredMembers.length})`, `HAMISHA (${filteredMembers.length})`)}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                  icon={<Download className="w-4 h-4" />}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 px-1">
            <span>
              {tx(lang, 'Affichage réel :', 'Oyo emonani :', 'Showing:', 'Onyesho halisi:')} <strong className="text-[#071A3E]">{filteredMembers.length}</strong> /{' '}
              <strong>{nonAdminUsers.length}</strong> {tx(lang, 'membres inscrits · Numéros bloqués définitivement :', 'bato bakomami · Ba numéros ekangami libela :', 'registered members · Permanently blocked numbers:', 'wanachama · Nambari zilizozuiwa:')} {' '}
              <strong className="text-red-700">{data.blockedPhones?.length || 0}</strong>
            </span>
            <button
              type="button"
              onClick={() => setShowIncompleteDrafts((v) => !v)}
              className="px-3 py-1 rounded-lg bg-amber-100 text-amber-950 font-bold text-[11px]"
            >
              {tx(lang, 'Inscriptions Incomplètes', 'Bakomi esili te', 'Incomplete Signups', 'Usajili Usiokamilika')} ({data.registrationDrafts?.length || 0}) {showIncompleteDrafts ? '▲' : '▼'}
            </button>
          </div>

          {showIncompleteDrafts && (data.registrationDrafts?.length || 0) > 0 && (
            <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 space-y-2">
              <p className="text-xs font-extrabold text-amber-950">
                {tx(lang, 'Inscriptions Incomplètes / Abandonnées en cours', 'Bakomi esili te / batikaki na nzela', 'Incomplete / Abandoned Signups', 'Usajili Usiokamilika')} ({data.registrationDrafts?.length || 0})
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                {(data.registrationDrafts || []).map((draft) => (
                  <div key={draft.id} className="bg-white rounded-xl border border-amber-200 p-3 space-y-1">
                    <div className="flex justify-between items-center gap-2">
                      <strong className="text-[#071A3E] truncate">{draft.name || tx(lang, 'Sans nom', 'Kombo te', 'Unnamed', 'Bila jina')}</strong>
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 font-bold text-[10px]">
                        {draft.accountChoice || 'CLIENT'}
                      </span>
                    </div>
                    <p className="font-mono-num text-slate-700">{draft.phone || tx(lang, 'Sans WhatsApp', 'WhatsApp te', 'No WhatsApp', 'Bila WhatsApp')}</p>
                    <p className="text-[11px] text-slate-500">
                      {draft.province || 'Kinshasa'} · {draft.commune || '-'}
                      {draft.profession ? ` · ${draft.profession}` : ''}
                    </p>
                    <div className="flex items-center justify-between pt-1">
                      <span className="font-mono-num text-[10px] text-slate-400">
                        {formatDateTimeFr(draft.updatedAt)}
                      </span>
                      {draft.phone && (
                        <a
                          href={buildWhatsAppLink(
                            tx(lang, `Bonjour ${draft.name || ''}, nous avons vu votre inscription NAYOPRO en cours. Besoin d'aide pour finaliser ?`, `Mbote ${draft.name || ''}, tomoni okomi na NAYOPRO. Olingi lisalisi mpo na kosilisa ?`, `Hello ${draft.name || ''}, we saw your NAYOPRO signup in progress. Need help completing it?`, `Habari ${draft.name || ''}, unahitaji msaada kukamilisha usajili wa NAYOPRO?`),
                            draft.phone
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-extrabold text-[10px]"
                        >
                          {tx(lang, 'Relancer WhatsApp', 'Tinda WhatsApp', 'Follow up WhatsApp', 'Fuata WhatsApp')}
                        </a>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-slate-900 text-white rounded-2xl border border-slate-700 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#00C2A8]" />
                <span className="text-xs font-extrabold uppercase tracking-wide">
                  {tx(lang, 'Outils Compte Test (Panneau Admin uniquement)', 'Bisaleli ya Compte Test (Admin kaka)', 'Test Account Tools (Admin Panel Only)', 'Zana za Akaunti ya Majaribio (Admin Pekee)')}
                </span>
              </div>
              <span className="text-[11px] font-bold text-emerald-300">
                {tx(lang, 'Compte Moteur Fondateur protégé', 'Compte Fondateur ebatelami', 'Founder account protected', 'Akaunti ya Mwanzilishi imelindwa')}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={testAccountQuery}
                onChange={(e) => setTestAccountQuery(e.target.value.toUpperCase())}
                placeholder="NAYO-CL-9121UX7"
                aria-label="Identifiant du compte test"
                className="flex-1 min-w-[200px] rounded-xl border border-slate-600 bg-slate-800 px-3 py-2 text-xs font-mono-num font-bold text-white placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={testAccountBusy}
                onClick={() => void handleUnblockTestAccount()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold hover:bg-[#00d6ba] disabled:opacity-60"
              >
                <Unlock className="w-3.5 h-3.5" />
                {tx(lang, 'Débloquer un compte test', 'Fungola compte test', 'Unblock test account', 'Fungua akaunti ya majaribio')}
              </button>
              <button
                type="button"
                disabled={testAccountBusy}
                onClick={() => void handleInspectTestAccountSecret()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-400 text-[#071A3E] text-xs font-extrabold hover:bg-amber-300 disabled:opacity-60"
              >
                <Eye className="w-3.5 h-3.5" />
                {tx(lang, 'Voir le Code Secret du compte test', 'Tala Code Secret ya compte test', 'View test account Secret Code', 'Ona Msimbo wa Siri wa majaribio')}
              </button>
              <button
                type="button"
                disabled={testAccountBusy}
                onClick={() => void handleBossPromoteTestToSeller()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 text-[#071A3E] text-xs font-extrabold hover:bg-emerald-400 disabled:opacity-60"
              >
                <Store className="w-3.5 h-3.5" />
                Passer en VENDEUR + Table (0 FC)
              </button>
              <button
                type="button"
                onClick={() => setBossCreateOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#071A3E] text-xs font-extrabold hover:bg-slate-100"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {bossCreateOpen ? 'Fermer Inscription Boss' : 'Inscrire Vendeur / Client (0 FC)'}
              </button>
            </div>

            {bossCreateOpen && (
              <form
                onSubmit={handleBossCreateMemberSubmit}
                className="bg-slate-800/95 border border-emerald-500/40 rounded-xl p-4 space-y-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-emerald-300">
                    Plein Pouvoir Boss (0 FC) — Créer un Vendeur ou Client sans paiement
                  </p>
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 font-bold text-[10px]">
                    GRATUIT · IMMÉDIAT
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={bossForm.name}
                    onChange={(e) => setBossForm((p) => ({ ...p, name: e.target.value }))}
                    placeholder="Nom complet *"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-semibold"
                  />
                  <input
                    type="tel"
                    value={bossForm.phone}
                    onChange={(e) => setBossForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="Téléphone / WhatsApp"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                  />
                  <input
                    type="email"
                    value={bossForm.email}
                    onChange={(e) => setBossForm((p) => ({ ...p, email: e.target.value }))}
                    placeholder="Email (facultatif)"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white"
                  />
                  <select
                    value={bossForm.roleChoice}
                    onChange={(e) => setBossForm((p) => ({ ...p, roleChoice: e.target.value as 'CLIENT' | 'VENDEUR' }))}
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-bold"
                  >
                    <option value="VENDEUR">Rôle : VENDEUR (avec Table)</option>
                    <option value="CLIENT">Rôle : CLIENT</option>
                  </select>
                  <input
                    type="text"
                    value={bossForm.commune}
                    onChange={(e) => setBossForm((p) => ({ ...p, commune: e.target.value }))}
                    placeholder="Commune (ex: Gombe)"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white"
                  />
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={bossForm.secretCode}
                    onChange={(e) => setBossForm((p) => ({ ...p, secretCode: e.target.value.replace(/\D/g, '').slice(0, 4) }))}
                    placeholder="Code Secret 4 chiffres (ou auto)"
                    className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                  />
                </div>
                {bossForm.roleChoice === 'VENDEUR' && (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      value={bossForm.shopName}
                      onChange={(e) => setBossForm((p) => ({ ...p, shopName: e.target.value }))}
                      placeholder="Nom Boutique"
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white"
                    />
                    <input
                      type="text"
                      value={bossForm.voterIdRef}
                      onChange={(e) => setBossForm((p) => ({ ...p, voterIdRef: e.target.value }))}
                      placeholder="Réf. Carte d'électeur"
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                    />
                    <select
                      value={bossForm.formulaId}
                      onChange={(e) => setBossForm((p) => ({ ...p, formulaId: e.target.value as '2H' | '6H' | '10H' | '24H' }))}
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-bold"
                    >
                      <option value="2H">Table Formule 2H (0 FC Boss)</option>
                      <option value="6H">Table Formule 6H (0 FC Boss)</option>
                      <option value="10H">Table Formule 10H (0 FC Boss)</option>
                      <option value="24H">Table Formule 24H (0 FC Boss)</option>
                    </select>
                    <input
                      type="text"
                      value={bossForm.tableNumber}
                      onChange={(e) => setBossForm((p) => ({ ...p, tableNumber: e.target.value.toUpperCase() }))}
                      placeholder="N° Table (ex: TBL-101 ou auto)"
                      className="rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-white font-mono-num"
                    />
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-600 cursor-pointer text-[11px] font-bold text-slate-200">
                    <Camera className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>{bossForm.photoUrl ? 'Photo ajoutée' : 'Ajouter photo (facultatif)'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={async (ev) => {
                        const f = ev.target.files?.[0];
                        if (!f) return;
                        try {
                          const up = await uploadMediaToCloudinary(f, 'image', { folder: 'nayopro/members' });
                          setBossForm((p) => ({ ...p, photoUrl: up.url }));
                        } catch {
                          const rd = new FileReader();
                          rd.onload = () => {
                            if (typeof rd.result === 'string') setBossForm((p) => ({ ...p, photoUrl: rd.result as string }));
                          };
                          rd.readAsDataURL(f);
                        }
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={bossCreateBusy}
                    className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] font-extrabold text-xs disabled:opacity-50"
                  >
                    {bossCreateBusy ? 'Création...' : 'Créer le compte & attribuer (0 FC)'}
                  </button>
                </div>
                {bossCreateResult && (
                  <p className="p-2.5 rounded-lg bg-emerald-950/90 border border-emerald-500/60 text-emerald-100 font-bold">
                    {bossCreateResult.message} · Matricule :{' '}
                    <span className="font-mono-num text-[#FFC107]">{bossCreateResult.matricule}</span> · Code Secret :{' '}
                    <span className="font-mono-num text-[#FFC107]">{bossCreateResult.codeSecret}</span>
                    {bossCreateResult.tableNumber ? ` · Table : ${bossCreateResult.tableNumber}` : ''}
                  </p>
                )}
              </form>
            )}

            {testAccountResetNotice && (
              <p className="text-xs font-extrabold text-emerald-100 bg-emerald-900/70 border border-emerald-500/60 rounded-xl px-3 py-2">
                {testAccountResetNotice}
              </p>
            )}

            {testAccountError && (
              <p className="text-xs font-bold text-rose-200 bg-rose-950/70 border border-rose-600/60 rounded-xl px-3 py-2">
                {testAccountError}
              </p>
            )}

            {testAccountInfo && (
              <div className="bg-slate-800/90 border border-slate-700 rounded-xl p-3 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-white">
                      {testAccountInfo.name}{' '}
                      <span className="font-mono-num text-[#00C2A8]">({testAccountInfo.exactMatricule})</span>
                    </p>
                    <p className="text-[11px] text-slate-300">
                      {testAccountInfo.email || '—'} · {testAccountInfo.phone || '—'} · Source : {testAccountInfo.source}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`px-2 py-0.5 rounded font-bold text-[11px] ${testAccountInfo.suspended || testAccountInfo.locked ? 'bg-rose-500/20 text-rose-200' : 'bg-emerald-500/20 text-emerald-200'}`}>
                      {testAccountInfo.status}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-700 text-slate-200 font-mono-num font-bold text-[11px]">
                      Essais échoués : {testAccountInfo.failureCount} / 3 ({testAccountInfo.attemptsRemaining} restant(s))
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-700">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-300 font-bold whitespace-nowrap">
                      {tx(lang, 'Code Secret :', 'Code Secret :', 'Secret Code:', 'Msimbo wa Siri:')}
                    </span>
                    <span
                      className={`inline-block w-[96px] text-center shrink-0 px-2.5 py-1 rounded-lg font-mono-num font-extrabold text-sm tracking-widest border-2 ${
                        testAccountCodeRevealed
                          ? testAccountInfo.secretCode
                            ? 'bg-white text-[#071A3E] border-[#00C2A8]'
                            : 'bg-amber-100 text-amber-950 border-amber-400 text-[11px] tracking-normal'
                          : 'bg-slate-100 text-[#071A3E] border-slate-300'
                      }`}
                    >
                      {testAccountCodeRevealed ? (testAccountInfo.secretCode || 'Non défini') : '••••'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setTestAccountCodeRevealed((v) => !v)}
                      className={`inline-flex items-center justify-center gap-1 w-[104px] shrink-0 px-2.5 py-1.5 rounded-lg text-[11px] font-extrabold transition-colors ${
                        testAccountCodeRevealed
                          ? 'bg-amber-400 hover:bg-amber-300 text-[#071A3E]'
                          : 'bg-[#00C2A8] hover:bg-[#00d6ba] text-[#071A3E]'
                      }`}
                    >
                      {testAccountCodeRevealed ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      {testAccountCodeRevealed ? tx(lang, 'Masquer', 'Bomba', 'Hide', 'Ficha') : tx(lang, 'Voir', 'Tala', 'Show', 'Onyesha')}
                    </button>
                  </div>

                  <form onSubmit={handleResetTestAccountCode} className="flex items-center gap-1.5">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={testAccountResetInput}
                      onChange={(e) => setTestAccountResetInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Auto / 4 chiffres"
                      className="w-32 rounded-lg border border-slate-500 bg-white px-2.5 py-1.5 text-xs font-mono-num font-bold text-[#071A3E] placeholder:text-slate-400"
                    />
                    <button
                      type="submit"
                      disabled={testAccountBusy}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] text-[11px] font-extrabold whitespace-nowrap shrink-0 disabled:opacity-50"
                    >
                      {tx(lang, 'Réinitialiser Code', 'Bongola Code', 'Reset Code', 'Weka Upya')}
                    </button>
                  </form>
                </div>
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-3 px-3">{tx(lang, 'Photo & Noms', 'Photo & Kombo', 'Photo & Name', 'Picha & Jina')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Matricule', 'Matricule', 'ID / Code', 'Nambari')}</th>
                    <th className="py-3 px-3">WhatsApp</th>
                    <th className="py-3 px-3">{tx(lang, 'Code Secret', 'Kode ya Secrète', 'Secret Code', 'Msimbo wa Siri')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Adresse Complète & GPS', 'Adresi & GPS', 'Full Address & GPS', 'Anwani & GPS')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Métier & Conditions', 'Mosala & Mibeko', 'Trade & Terms', 'Kazi & Masharti')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Inscription', 'Mokolo ya Kokoma', 'Joined', 'Tarehe')}</th>
                    <th className="py-3 px-3">{tx(lang, 'Statut', 'Statut', 'Status', 'Hali')}</th>
                    <th className="py-3 px-3 text-right">{tx(lang, 'Actions', 'Misala', 'Actions', 'Vitendo')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredMembers.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        {tx(lang, 'Aucun membre trouvé pour ce filtre.', 'Moto moko te amonani.', 'No member found for this filter.', 'Hakuna mwanachama aliyepatikana.')}
                      </td>
                    </tr>
                  ) : (
                    filteredMembers.map((m) => {
                      const revealed = Boolean(revealedSecretIds[m.user.id]);
                      return (
                        <tr
                          key={m.user.id}
                          onClick={() => void openMemberDossier(m.user.id)}
                          className="hover:bg-slate-50/80 cursor-pointer"
                        >
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              {m.user.avatarDataUrl || m.provider?.avatarDataUrl ? (
                                <img
                                  src={m.user.avatarDataUrl || m.provider?.avatarDataUrl}
                                  alt={m.user.name}
                                  className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0"
                                />
                              ) : (
                                <ExpertAvatar
                                  name={m.user.name}
                                  avatarKey={m.provider?.avatarKey || 'plombier'}
                                  size="sm"
                                />
                              )}
                              <div className="min-w-0">
                                <p className="font-bold text-[#071A3E] truncate max-w-[160px]">{m.user.name}</p>
                                <p className="text-[10px] text-slate-500">{m.categoryLabel}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num font-bold text-[11px]">
                              {m.user.matricule || m.user.jobMatricule || '-'}
                            </span>
                            {m.user.jobMatricule && m.user.matricule && (
                              <span className="block mt-1 px-2 py-0.5 rounded bg-[#00C2A8]/20 text-[#071A3E] font-mono-num font-bold text-[10px] w-fit">
                                {m.user.jobMatricule}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 font-mono-num whitespace-nowrap text-slate-700">
                            {m.user.phone || m.user.email || '-'}
                            {m.user.phone && m.user.email && (
                              <span className="block text-[10px] text-slate-500">{m.user.email}</span>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`inline-block w-[92px] text-center shrink-0 font-mono-num font-extrabold px-2 py-1 rounded border text-xs ${
                                  revealed
                                    ? m.user.adminVisibleCode
                                      ? 'bg-emerald-50 border-emerald-300 text-emerald-950 tracking-widest'
                                      : 'bg-amber-50 border-amber-300 text-amber-900 text-[11px]'
                                    : 'bg-slate-100 border-slate-200 text-[#071A3E] tracking-widest'
                                }`}
                              >
                                {revealed ? m.user.adminVisibleCode || tx(lang, 'Non défini', 'Etiami te', 'Not set', 'Haijawekwa') : '••••'}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleToggleTableSecretReveal(m.user)}
                                className={`w-[86px] justify-center shrink-0 px-2 py-1 rounded text-[10px] font-extrabold inline-flex items-center gap-1 transition-colors ${
                                  revealed
                                    ? 'bg-amber-400 hover:bg-amber-300 text-[#071A3E]'
                                    : 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
                                }`}
                              >
                                {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                                {revealed ? tx(lang, 'MASQUER', 'BOMBA', 'HIDE', 'FICHA') : tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResetCodeTarget(m.user);
                                  setResetCodeInput('');
                                }}
                                className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-extrabold shrink-0"
                              >
                                {tx(lang, 'Réinit.', 'Bongola', 'Reset', 'Weka upya')}
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-[11px] text-slate-600 max-w-[220px]">
                            <p className="font-semibold text-slate-800 truncate">
                              {m.province} · {m.commune}
                              {m.quartier ? ` · Q/${m.quartier}` : ''}
                            </p>
                            <p className="truncate text-slate-500">
                              Av. {m.user.avenue || '-'} · N° {m.user.parcelNumber || '-'}
                            </p>
                            {m.gpsLat != null && m.gpsLng != null && (
                              <p className="font-mono-num text-[10px] text-[#00C2A8]">
                                GPS: {m.gpsLat.toFixed(4)}, {m.gpsLng.toFixed(4)}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-700 max-w-[160px]">
                            <p className="truncate font-semibold">{m.metier}</p>
                            <p className="text-[10px] font-mono-num text-slate-500">
                              Cond:{' '}
                              {m.user.conditionsAccepted
                                ? `${tx(lang, 'OUI', 'IYO', 'YES', 'NDIO')} (${formatDateTimeFr(m.user.conditionsAcceptedAt || m.user.createdAt)})`
                                : tx(lang, 'NON', 'TE', 'NO', 'HAPANA')}
                            </p>
                          </td>
                          <td className="py-3 px-3 font-mono-num whitespace-nowrap text-slate-500 text-[11px]">
                            {formatDateTimeFr(m.user.createdAt)}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                m.statusLabel === 'BLOQUÉ'
                                  ? 'bg-red-600 text-white'
                                  : m.statusLabel === 'SIGNALÉ'
                                    ? 'bg-red-100 text-red-800'
                                    : m.statusLabel === 'EN ATTENTE'
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-[#00C2A8]/20 text-[#071A3E]'
                              }`}
                            >
                              {m.statusLabel}
                            </span>
                          </td>
                          <td className="py-3 px-3 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-wrap justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setActivationTargetUser(m.user);
                                  setActivationDuration('1_MONTH');
                                  setActivationStartDate(new Date().toISOString().slice(0, 10));
                                }}
                                className="px-2 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[10px] font-extrabold"
                              >
                                {tx(lang, 'ACTIVER', 'FUNGOLA', 'ACTIVATE', 'WASHA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenEditMember(m.user, m.provider)}
                                className="px-2 py-1 rounded-lg bg-amber-100 text-amber-950 text-[10px] font-extrabold"
                              >
                                {tx(lang, 'MODIFIER', 'BONGOLA', 'EDIT', 'HARIRI')}
                              </button>
                              {m.provider && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    void handleProviderAction(
                                      m.provider!.id,
                                      m.provider!.subscriptionStatus === 'ACTIF' ? 'DESACTIVER' : 'ACTIVER'
                                    )
                                  }
                                  className="px-2 py-1 rounded-lg bg-slate-200 text-slate-800 text-[10px] font-bold"
                                >
                                  {m.provider.subscriptionStatus === 'ACTIF'
                                    ? tx(lang, 'DÉSACTIVER', 'KANGA', 'DISABLE', 'ZIMA')
                                    : tx(lang, 'VALIDER', 'NDIMA', 'APPROVE', 'THIBITISHA')}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleBlockUser(m.user.id, m.isBlocked ? 'UNBLOCK' : 'BLOCK')}
                                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold ${
                                  m.isBlocked ? 'bg-indigo-600 text-white' : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {m.isBlocked
                                  ? tx(lang, 'DÉBLOQUER', 'FUNGOLA', 'UNBLOCK', 'FUNGUA')
                                  : tx(lang, 'BLOQUER', 'KANGA', 'BLOCK', 'ZUIA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => void openMemberDossier(m.user.id)}
                                className="px-2 py-1 rounded-lg bg-[#071A3E] text-white text-[10px] font-bold"
                              >
                                {dossierLoading ? '...' : tx(lang, 'FICHE', 'DOSSIER', 'FILE', 'JALADA')}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteConfirmUser(m.user)}
                                className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-bold"
                              >
                                {tx(lang, 'SUPPR.', 'LONGOLA', 'DEL', 'FUTA')}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* PAGE [ PRIX + TAUX ] — ADMIN SEUL FIXE LES PRIX CDF ET LES TAUX */}
      {/* ================================================================ */}
      {menu === 'pricing' && (
        <div className="space-y-6">
          <form
            onSubmit={handleSavePricingAndRates}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-5 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Contrôle Administrateur Exclusif', 'Bokonzi ya Admin kaka', 'Admin Exclusive Control')}
                </p>
                <h2 className="font-display font-extrabold text-xl text-[#071A3E]">
                  [ {tr.menus.pricing} ]
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {tx(
                    lang,
                    'Paiement en Francs Congolais uniquement (4 Profils × 3 Catégories A/B/C = 12 tarifs). Toute modification met à jour en direct la bande défilante, la page Abonnement et la vérification de capture.',
                    'Lifuti na Franc Congolais kaka (Ba Profils 4 × Ba Catégories 3 A/B/C = ntalo 12). Mbongwana nyonso ekobongola mbala moko bande défilante mpe page Abonnement.',
                    'Payment in Congolese Francs only (4 Profiles × 3 Categories A/B/C = 12 prices). Changes update the ticker banner, subscription page, and screenshot verifier live.'
                  )}
                </p>
              </div>
              <span className="px-3 py-1.5 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold">
                {tx(lang, 'CDF UNIQUEMENT', 'CDF KAKA', 'CDF ONLY')}
              </span>
            </div>

            {/* MATRICE 12 PRIX EN CDF : 4 PROFILS x 3 CATÉGORIES */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
              {(
                [
                  { role: 'EXPERT' as AccountCategory, fr: 'Expert', ln: 'Expert', en: 'Expert' },
                  { role: 'VENDEUR' as AccountCategory, fr: 'Vendeur', ln: 'Motekisi', en: 'Seller' },
                  { role: 'FOURNISSEUR' as AccountCategory, fr: 'Fournisseur', ln: 'Fournisseur', en: 'Supplier' },
                  { role: 'ENTREPRISE' as AccountCategory, fr: 'Entreprise', ln: 'Entreprise', en: 'Company' },
                ] as const
              ).map((prof) => (
                <div key={prof.role} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-display font-extrabold text-sm text-[#071A3E]">
                      {tx(lang, prof.fr, prof.ln, prof.en)}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num text-[10px] font-bold">
                      {prof.role}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {CATEGORY_CODES.map((code) => {
                      const meta = SUBSCRIPTION_CATEGORIES[code];
                      return (
                        <div key={code} className="space-y-1">
                          <label className="block font-extrabold text-[11px] text-slate-700">
                            {meta.shortLabel} ({meta.durationDays}j)
                          </label>
                          <div className="relative">
                            <input
                              type="number"
                              min={500}
                              required
                              value={categoryPricingState[prof.role]?.[code] ?? ''}
                              onChange={(e) => {
                                const val = Math.max(0, Math.round(Number(e.target.value) || 0));
                                setCategoryPricingState((prev) => ({
                                  ...prev,
                                  [prof.role]: {
                                    ...prev[prof.role],
                                    [code]: val,
                                  },
                                }));
                                if (code === 'C') {
                                  if (prof.role === 'EXPERT') setPriceExpertInput(String(val));
                                  if (prof.role === 'VENDEUR') setPriceVendeurInput(String(val));
                                  if (prof.role === 'FOURNISSEUR') setPriceFournisseurInput(String(val));
                                  if (prof.role === 'ENTREPRISE') setPriceEntrepriseInput(String(val));
                                }
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white pl-3 pr-10 py-2 text-sm font-mono-num font-bold"
                            />
                            <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-extrabold text-slate-500">
                              CDF
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                <label className="block font-extrabold text-[#071A3E]">
                  {tx(lang, 'Taux du jour : 1 Dollar ($) = (CDF)', 'Taux ya lelo : 1 Dollar ($) = (CDF)', 'Daily Rate: $1 = (CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-sm font-mono-num font-bold"
                />
              </div>
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-1.5">
                <label className="block font-extrabold text-[#071A3E]">
                  {tx(lang, 'Taux du jour : 1 Euro (€) = (CDF)', 'Taux ya lelo : 1 Euro (€) = (CDF)', 'Daily Rate: €1 = (CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={eurRateInput}
                  onChange={(e) => setEurRateInput(e.target.value)}
                  className="w-full rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-sm font-mono-num font-bold"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-3 text-xs">
              <div className="space-y-1">
                <label className="block font-extrabold text-amber-950">
                  {tx(lang, 'Titre du message global', 'Moto ya sango ya mokili mobimba', 'Global message title')}
                </label>
                <input
                  type="text"
                  value={globalMsgTitleInput}
                  onChange={(e) => setGlobalMsgTitleInput(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-bold text-slate-900"
                  placeholder="Période gratuite jusqu'en Janvier"
                />
              </div>
              <div className="space-y-1">
                <label className="block font-extrabold text-amber-950">
                  {tx(lang, 'Sous-texte du message', 'Mwa sango ya pembeni', 'Message subtitle')}
                </label>
                <input
                  type="text"
                  value={globalMsgSubtitleInput}
                  onChange={(e) => setGlobalMsgSubtitleInput(e.target.value)}
                  className="w-full rounded-xl border border-amber-300 bg-white px-3 py-2 font-bold text-slate-900"
                  placeholder="Inscription gratuite - Abonnement payant à partir de Janvier"
                />
              </div>
              <label className="flex items-center gap-3 pt-1 font-extrabold text-amber-950 cursor-pointer">
                <input
                  type="checkbox"
                  checked={globalMsgEnabledInput}
                  onChange={(e) => setGlobalMsgEnabledInput(e.target.checked)}
                  className="w-4 h-4 accent-[#071A3E]"
                />
                <span>
                  {tx(
                    lang,
                    'Afficher ce message chez tout le monde',
                    'Lakisa sango oyo epai ya moto nyonso',
                    'Show this message to everyone'
                  )}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {tx(
                  lang,
                  'Les taux $ et € servent uniquement à informer les utilisateurs. Tous les abonnements sont payés exclusivement en CDF.',
                  'Taux ya $ mpe € ezali kaka mpo na boyebi. Abonnement nyonso efutamaka kaka na CDF.',
                  'USD and EUR rates are informational only. All subscriptions are paid strictly in CDF.'
                )}
              </p>
              <button
                type="submit"
                disabled={savingPricingRates}
                className="px-6 py-3 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold hover:bg-[#0A2A5E] disabled:opacity-60"
              >
                {savingPricingRates
                  ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...')
                  : tx(lang, 'ENREGISTRER PRIX + TAUX', 'BOMBA PRIX + TAUX', 'SAVE PRICES + RATES')}
              </button>
            </div>
          </form>

          {/* [ MES NUMÉROS DE PAIEMENT ] — GESTION EN DIRECT */}
          <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-4 shadow-sm text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display font-extrabold text-lg text-[#071A3E]">
                  [ {tx(lang, 'MES NUMÉROS DE PAIEMENT', 'BA NIMERO NA NGAI YA LIFUTI', 'MY PAYMENT NUMBERS')} ]
                </h3>
                <p className="text-slate-600 mt-0.5">
                  {tx(
                    lang,
                    'Modifiez, activez, désactivez ou ajoutez un opérateur (Vodacom M-Pesa, Orange Money, Airtel Money). Mise à jour instantanée sur la bande défilante et le formulaire Abonnement.',
                    'Bongola, fungola, kanga to bakisa opérateur (M-Pesa, Orange Money, Airtel Money). Mbongwana ekobima mbala moko.',
                    'Edit, enable, disable, or add a Mobile Money operator. Syncs live to the ticker banner and subscription page.'
                  )}
                </p>
              </div>
              <button
                type="button"
                disabled={savingPaymentNumbers}
                onClick={() => void handleSavePaymentNumbers()}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold hover:bg-[#00b098] disabled:opacity-60"
              >
                {savingPaymentNumbers
                  ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...')
                  : tx(lang, 'ENREGISTRER MES NUMÉROS', 'BOMBA BA NIMERO', 'SAVE PAYMENT NUMBERS')}
              </button>
            </div>

            <div className="space-y-3">
              {paymentNumbersList.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`rounded-2xl border p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-center ${
                    entry.enabled ? 'bg-emerald-50/50 border-emerald-200' : 'bg-slate-50 border-slate-200 opacity-80'
                  }`}
                >
                  <div className="sm:col-span-3 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <PaymentLogo operator={entry.operator} size="sm" />
                      <span className="inline-block px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-extrabold">
                        {entry.operator}
                      </span>
                    </div>
                    <input
                      type="text"
                      value={entry.label}
                      onChange={(e) =>
                        setPaymentNumbersList((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, label: e.target.value } : item))
                        )
                      }
                      className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                    />
                  </div>
                  <div className="sm:col-span-4 space-y-1">
                    <label className="block font-bold text-slate-600 text-[11px]">
                      {tx(lang, 'Numéro officiel', 'Nimero ya solo', 'Official Number')}
                    </label>
                    <input
                      type="text"
                      value={entry.phone}
                      onChange={(e) =>
                        setPaymentNumbersList((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, phone: e.target.value } : item))
                        )
                      }
                      placeholder="+243 ..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-bold"
                    />
                  </div>
                  <div className="sm:col-span-3 space-y-1">
                    <label className="block font-bold text-slate-600 text-[11px]">
                      {tx(lang, 'Nom accepté', 'Kombo ya compte', 'Accepted Account Name')}
                    </label>
                    <input
                      type="text"
                      value={entry.acceptedName}
                      onChange={(e) =>
                        setPaymentNumbersList((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, acceptedName: e.target.value } : item))
                        )
                      }
                      placeholder="Nom titulaire"
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2 flex items-center justify-between sm:justify-end gap-2">
                    <label className="inline-flex items-center gap-1.5 font-extrabold text-[#071A3E] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onChange={(e) =>
                          setPaymentNumbersList((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                          )
                        }
                        className="w-4 h-4 accent-[#00C2A8]"
                      />
                      <span>{entry.enabled ? tx(lang, 'Actif', 'Etamboli', 'Active') : tx(lang, 'Off', 'Ekangi', 'Off')}</span>
                    </label>
                    {paymentNumbersList.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPaymentNumbersList((prev) => prev.filter((item) => item.id !== entry.id))
                        }
                        className="p-2 rounded-xl bg-red-50 text-red-600 hover:bg-red-100"
                        title={tx(lang, 'Supprimer', 'Longola', 'Delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="rounded-2xl bg-slate-50 border border-dashed border-slate-300 p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
              <div className="sm:col-span-3">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Nouvel opérateur', 'Opérateur ya sika', 'New Operator')}
                </label>
                <select
                  value={newOpName}
                  onChange={(e) => setNewOpName(e.target.value as PaymentNumberEntry['operator'])}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                >
                  <option value="M-Pesa">Vodacom M-Pesa</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Airtel Money">Airtel Money</option>
                </select>
              </div>
              <div className="sm:col-span-4">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Numéro (+243...)', 'Nimero (+243...)', 'Phone (+243...)')}
                </label>
                <input
                  type="text"
                  value={newOpPhone}
                  onChange={(e) => setNewOpPhone(e.target.value)}
                  placeholder="+243 99 ..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Nom du titulaire', 'Kombo ya moto', 'Account Holder Name')}
                </label>
                <input
                  type="text"
                  value={newOpAccountName}
                  onChange={(e) => setNewOpAccountName(e.target.value)}
                  placeholder="Ex: NAYOPRO"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
              </div>
              <div className="sm:col-span-2">
                <button
                  type="button"
                  disabled={savingPaymentNumbers}
                  onClick={() => void handleAddPaymentNumber()}
                  className="w-full py-2 px-3 rounded-xl bg-[#071A3E] text-[#FFC107] font-extrabold hover:bg-[#0A2A5E]"
                >
                  + {tx(lang, 'Ajouter', 'Bakisa', 'Add')}
                </button>
              </div>
            </div>
          </div>

          {/* TARIFS PANNEAU PUBLICITAIRE PAR ZONE (CDF UNIQUEMENT — PARAMÈTRES FIREBASE) */}
          <form
            onSubmit={handleSaveAdZonePricing}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-4 text-xs shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <Megaphone className="w-5 h-5 text-[#00C2A8]" />
                  Tarifs Panneau Publicitaire par Zone (CDF uniquement)
                </h3>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  Synchronisé en direct dans Firebase (<code className="font-mono-num">parametres/pub_pricing</code>) — l&apos;Admin seul fixe les prix.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingAdZonePricing || isLocked('admin-save-pub-zone-pricing')}
                className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black hover:bg-[#0A2A5E] disabled:opacity-60"
              >
                {savingAdZonePricing ? 'Enregistrement...' : 'Enregistrer Tarifs Pub (CDF)'}
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <label className="block font-black text-[#071A3E] mb-1">
                  [ ] PAR PROVINCE (CDF)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={adZonePricing.priceProvinceCdf}
                  onChange={(e) =>
                    setAdZonePricing((prev) => ({
                      ...prev,
                      priceProvinceCdf: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-black text-sm text-[#071A3E]"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Ex : Kinshasa, Haut-Katanga, Nord-Kivu...
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <label className="block font-black text-[#071A3E] mb-1">
                  [ ] PAR PAYS (CDF)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={adZonePricing.pricePaysCdf}
                  onChange={(e) =>
                    setAdZonePricing((prev) => ({
                      ...prev,
                      pricePaysCdf: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-black text-sm text-[#071A3E]"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Ex : RDC, Congo-Brazzaville, Cameroun...
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
                <label className="block font-black text-[#071A3E] mb-1">
                  [ ] INTERNATIONAL (CDF)
                </label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={adZonePricing.priceInternationalCdf}
                  onChange={(e) =>
                    setAdZonePricing((prev) => ({
                      ...prev,
                      priceInternationalCdf: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-black text-sm text-[#071A3E]"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Tout le monde voit partout dans le monde.
                </p>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 3 : ABONNEMENTS (CAPTURES 1-CLIC + 5 ONGLETS COULEUR) */}
      {/* ================================================================ */}
      {menu === 'subscriptions' && (() => {
        const mergedMap = new Map<string, SubscriptionPayment>();
        for (const p of data.payments || []) mergedMap.set(p.id, p);
        for (const p of firestoreAbonnements) mergedMap.set(p.id, p);
        const allPayments = Array.from(mergedMap.values()).sort((a, b) => {
          if (a.status === 'En attente' && b.status !== 'En attente') return -1;
          if (a.status !== 'En attente' && b.status === 'En attente') return 1;
          return Date.parse(b.createdAt) - Date.parse(a.createdAt);
        });
        const pendingCount = allPayments.filter((p) => p.status === 'En attente').length;

        return (
          <div className="space-y-4">
            {/* BARRE OUTILS POINT 10 [ VÉRIFIER UNE RÉFÉRENCE ] + POINT 14 [ CRÉER UN COMPTE POUR LUI ] */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <form
                onSubmit={handleVerifyReference}
                className="lg:col-span-2 bg-white rounded-2xl border-2 border-[#071A3E] p-4 space-y-3 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-extrabold text-sm text-[#071A3E] flex items-center gap-2">
                    <Search className="w-4 h-4 text-[#00C2A8]" />
                    [ {tx(lang, 'VÉRIFIER UNE RÉFÉRENCE', 'TALA REFERANSI', 'VERIFY A REFERENCE')} ]
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {tx(lang, 'Anti-doublon · Vérification instantanée Firebase', 'Anti-doublon Firebase', 'Instant Firebase duplicate check')}
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={verifyRefInput}
                    onChange={(e) => setVerifyRefInput(e.target.value)}
                    placeholder="Ex: DL156RYIX6L / CI261127.1905.C24032 / CI261201.1003.B28614"
                    className="flex-1 min-w-[200px] rounded-xl border border-slate-300 px-3 py-2 font-mono-num uppercase font-bold"
                  />
                  <button
                    type="submit"
                    disabled={verifyingRef}
                    className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-extrabold hover:bg-[#0A2A5E] disabled:opacity-60"
                  >
                    {verifyingRef
                      ? tx(lang, 'Recherche...', 'Ezali koluka...', 'Checking...')
                      : tx(lang, 'VÉRIFIER', 'TALA', 'CHECK')}
                  </button>
                </div>
                {verifyRefResult && (
                  <div
                    className={`rounded-xl p-3 border font-semibold space-y-1 ${
                      verifyRefResult.blocked
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : verifyRefResult.exists
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : 'bg-emerald-50 border-emerald-300 text-emerald-950'
                    }`}
                  >
                    <p>{verifyRefResult.message}</p>
                    {(verifyRefResult.providerName || verifyRefResult.operator || verifyRefResult.categoryLabel) && (
                      <p className="text-[11px] font-mono-num">
                        {verifyRefResult.providerName ? `${verifyRefResult.providerName} · ` : ''}
                        {verifyRefResult.operator ? `${verifyRefResult.operator} · ` : ''}
                        {verifyRefResult.categoryLabel ? `${verifyRefResult.categoryLabel} · ` : ''}
                        {verifyRefResult.amountCdf ? `${formatSpaced(verifyRefResult.amountCdf)} CDF · ` : ''}
                        {verifyRefResult.validatedAt ? formatDateTimeExactCongo(verifyRefResult.validatedAt, lang).full : ''}
                      </p>
                    )}
                    {verifyRefResult.matchedPaiementRecu && (
                      <p className="text-[11px] font-black text-emerald-700">
                        🟢 SMS reçu confirmé (paiements_recus) : {formatSpaced(verifyRefResult.matchedPaiementRecu.montant ?? verifyRefResult.matchedPaiementRecu.amountCdf ?? 0)} CDF ·{' '}
                        {verifyRefResult.matchedPaiementRecu.operateur || verifyRefResult.matchedPaiementRecu.operator} · Payeur {verifyRefResult.matchedPaiementRecu.numeroPayeur || '-'}
                      </p>
                    )}
                  </div>
                )}
              </form>

              <div className="bg-gradient-to-br from-[#071A3E] to-[#0A2A5E] text-white rounded-2xl p-4 flex flex-col justify-between gap-3 text-xs">
                <div>
                  <p className="text-[11px] font-extrabold text-[#FFC107] uppercase">
                    {tx(lang, 'Assistance Membre', 'Lisalisi ya Mosangani', 'Member Assistance')}
                  </p>
                  <h3 className="font-display font-extrabold text-base mt-0.5">
                    [ {tx(lang, 'CRÉER UN COMPTE POUR LUI', 'SALELA YE COMPTE', 'CREATE ACCOUNT FOR MEMBER')} ]
                  </h3>
                  <p className="text-slate-200 mt-1 leading-relaxed">
                    {tx(
                      lang,
                      'Un client vous paie directement ou par téléphone ? Créez son profil et activez son abonnement immédiatement.',
                      'Client afuti yo mbala moko ? Salela ye profil mpe fungola abonnement na ye sikoyo.',
                      'Create a member profile and activate their CDF subscription immediately.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const defaultPrice = getCategoryPriceForProfile(
                      data.subscriptionConfig,
                      createMemAccountCat,
                      createMemCatCode
                    );
                    setCreateMemAmountCdf(String(defaultPrice));
                    setShowCreateMemberModal(true);
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] font-extrabold inline-flex items-center justify-center gap-2"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>[ {tx(lang, 'CRÉER UN COMPTE POUR LUI', 'SALELA YE COMPTE', 'CREATE ACCOUNT')} ]</span>
                </button>
              </div>
            </div>

            {/* FILE DE VALIDATION 1 CLIC DES CAPTURES MOBILE MONEY */}
            <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display font-extrabold text-base text-[#071A3E]">
                    {tx(lang, 'Captures de Paiement CDF — Validation 1 Clic', 'Bafɔtɔ ya Lifuti CDF — Kondima na Clic 1', 'CDF Payment Screenshots — 1-Click Validation')}
                  </h2>
                  <p className="text-xs text-slate-600">
                    {tx(
                      lang,
                      'Vérifiez la capture (zoomable) et cliquez sur [ VALIDER ] ou [ REFUSER ].',
                      'Tala fɔtɔ mpe finá [ VALIDER ] to [ REFUSER ].',
                      'Inspect the zoomable screenshot and click [ VALIDER ] or [ REFUSER ].'
                    )}
                  </p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-amber-100 text-amber-950 font-mono-num text-xs font-extrabold">
                  {pendingCount} {tx(lang, 'en attente', 'ezali kozela', 'pending')}
                </span>
              </div>

              {allPayments.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">
                  {tx(lang, 'Aucune capture envoyée pour le moment.', 'Fɔtɔ moko etindami nanu te.', 'No screenshots submitted yet.')}
                </p>
              ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                  {allPayments.slice(0, 30).map((pay) => {
                    const expectedAmt = pay.expectedAmountCdf ?? pay.amountCdf;
                    const paidAmt = pay.paidAmountCdf ?? pay.amountCdf;
                    const busy = paymentDecisionBusyId === pay.id;
                    const catLabel = pay.categoryLabel || `Catégorie ${pay.categoryCode || 'C'}`;
                    return (
                      <div
                        key={pay.id}
                        className={`rounded-2xl border p-3.5 text-xs space-y-2.5 ${
                          pay.status === 'En attente'
                            ? 'bg-amber-50/70 border-amber-300'
                            : pay.status === 'Validé'
                              ? 'bg-emerald-50/60 border-emerald-200'
                              : 'bg-red-50/60 border-red-200'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <p className="font-display font-extrabold text-sm text-[#071A3E]">
                              {pay.providerName}{' '}
                              <span className="text-[11px] font-bold text-slate-500">({pay.accountCategory})</span>
                            </p>
                            <p className="text-[11px] font-bold text-[#008f7a]">
                              {catLabel} · {pay.operator} · {formatDateTimeExactCongo(pay.createdAt, lang).full}
                            </p>
                            <p className="text-slate-700 font-mono-num">
                              {tx(lang, 'Montant attendu :', 'Motango esengeli :', 'Expected:')} <strong>{formatSpaced(expectedAmt)} CDF</strong> ·{' '}
                              {tx(lang, 'Sur capture :', 'Na fɔtɔ :', 'On screenshot:')} <strong>{formatSpaced(paidAmt)} CDF</strong>
                            </p>
                            <p className="text-slate-700 font-mono-num">
                              {tx(lang, 'Référence :', 'Referansi :', 'Ref:')} <strong>{pay.transactionRef}</strong> ·{' '}
                              {tx(lang, 'Tél Mobile Money :', 'Tél Mobile Money :', 'Mobile Money:')} <strong>{pay.payerPhone || '-'}</strong>
                            </p>
                            {/* Badge Tri automatique Section 19 + CGU Section 18 */}
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10px] font-black border ${
                                  pay.triageColor === 'VERT'
                                    ? 'bg-emerald-100 border-emerald-400 text-emerald-900'
                                    : pay.triageColor === 'ROUGE'
                                      ? 'bg-red-100 border-red-400 text-red-800'
                                      : 'bg-amber-100 border-amber-400 text-amber-900'
                                }`}
                              >
                                {pay.triageLabel ||
                                  (pay.triageColor === 'VERT'
                                    ? '🟢 VERT (95% sûr)'
                                    : pay.triageColor === 'ROUGE'
                                      ? '🔴 ROUGE (Faux)'
                                      : '🟡 ORANGE (À vérifier)')}
                              </span>
                              {pay.conditionsAccepted && (
                                <span className="px-2 py-0.5 rounded-lg bg-[#00C2A8]/15 text-[#071A3E] text-[10px] font-bold">
                                  ✓ CGU acceptées
                                </span>
                              )}
                            </div>
                            {pay.ocrSummary && (
                              <p className="text-[10px] text-slate-600 font-medium">{pay.ocrSummary}</p>
                            )}
                          </div>
                          <span
                            className={`px-2 py-1 rounded-lg font-extrabold text-[10px] shrink-0 ${
                              pay.status === 'Validé'
                                ? 'bg-emerald-600 text-white'
                                : pay.status === 'Rejeté'
                                  ? 'bg-red-600 text-white'
                                  : 'bg-[#00C2A8] text-[#071A3E]'
                            }`}
                          >
                            {pay.status === 'En attente'
                              ? `Statut : ${pay.verificationStatus || 'CORRECT'}`
                              : pay.status}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {pay.proofDataUrl ? (
                            <button
                              type="button"
                              onClick={() => {
                                setCapturePreviewPayment(pay);
                                setCaptureZoomed(false);
                              }}
                              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-300 font-bold text-[#071A3E] hover:border-[#00C2A8]"
                            >
                              <img
                                src={pay.proofDataUrl}
                                alt={pay.providerName}
                                className="w-8 h-8 rounded object-cover"
                              />
                              <span>{tx(lang, 'Voir Capture', 'Tala Fɔtɔ', 'View Screenshot')}</span>
                            </button>
                          ) : (
                            <span className="text-slate-500">{tx(lang, 'Aucune capture', 'Fɔtɔ te', 'No screenshot')}</span>
                          )}

                          {pay.status === 'En attente' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePaymentCaptureDecision(pay, 'VALIDER')}
                                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold disabled:opacity-60"
                              >
                                VALIDER
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handlePaymentCaptureDecision(pay, 'REFUSER')}
                                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold disabled:opacity-60"
                              >
                                REFUSER
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 5 ONGLETS COULEUR PAR STATUT */}
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'ACTIFS', cls: 'bg-emerald-600 text-white', idle: 'bg-emerald-50 text-emerald-900 border-emerald-200' },
                  { id: 'EN_ATTENTE', cls: 'bg-amber-500 text-[#071A3E]', idle: 'bg-amber-50 text-amber-900 border-amber-200' },
                  { id: 'EXPIRING_3D', cls: 'bg-orange-500 text-white', idle: 'bg-orange-50 text-orange-900 border-orange-200' },
                  { id: 'EXPIRED', cls: 'bg-slate-700 text-white', idle: 'bg-slate-100 text-slate-700 border-slate-200' },
                  { id: 'BLOCKED', cls: 'bg-red-600 text-white', idle: 'bg-red-50 text-red-800 border-red-200' },
                ] as const
              ).map((t) => {
                const active = subTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSubTab(t.id)}
                    className={`px-3.5 py-2.5 rounded-xl text-xs font-extrabold border whitespace-nowrap flex items-center gap-2 ${
                      active ? `${t.cls} border-transparent` : t.idle
                    }`}
                  >
                    <span>{tr.subTabs[t.id]}</span>
                    <span className="px-1.5 py-0.5 rounded bg-black/15 font-mono-num text-[10px]">
                      {subscriptionBuckets[t.id].length}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {subscriptionBuckets[subTab].length === 0 ? (
                <div className="md:col-span-2 bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                  {tx(lang, 'Aucun abonnement dans cet onglet.', 'Abonnement moko te awa.', 'No subscriptions in this tab.', 'Hakuna usajili hapa.')}
                </div>
              ) : (
                subscriptionBuckets[subTab]
                  .filter((m) =>
                    matchesSearch([m.user.name, m.user.phone, m.user.matricule, m.metier, m.province, m.commune])
                  )
                  .map((m) => {
                    const endIso = m.provider?.subscriptionEndAt;
                    const countdown = computeRemainingCountdown(endIso, lang);
                    const needsReminder = subTab === 'EXPIRING_3D' || subTab === 'EXPIRED' || (endIso && countdown.days <= 2);
                    const reminderMsg =
                      subTab === 'EXPIRED' || countdown.expired
                        ? `Bonjour ${m.user.name}, votre abonnement NAYOPRO est expiré. Renouvelez votre abonnement en CDF dès maintenant pour rester visible.`
                        : `Bonjour ${m.user.name}, votre abonnement NAYOPRO expire bientôt (reste ${countdown.text}). Pensez à renouveler en CDF sur NAYOPRO.`;
                    return (
                      <div key={m.user.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num font-bold">
                                {m.user.matricule || m.user.jobMatricule || '-'}
                              </span>
                              <strong className="text-sm text-[#071A3E]">{m.user.name}</strong>
                            </div>
                            <p className="text-slate-600 mt-0.5">
                              {m.categoryLabel} · {m.metier} · {m.province} ({m.commune})
                            </p>
                            <p className="font-mono-num text-slate-500 mt-0.5">{m.user.phone}</p>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-extrabold text-[#071A3E]">
                            {m.provider?.subscriptionStatus || m.user.jobStatus || m.statusLabel}
                          </span>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-2.5 font-mono-num text-[11px] text-slate-700 space-y-1">
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>{tx(lang, 'Début :', 'Ebandeli :', 'Start:')} {formatDateTimeExactCongo(m.provider?.subscriptionStartAt, lang).full}</span>
                            <span>{tx(lang, 'Fin :', 'Suka :', 'End:')} {formatDateTimeExactCongo(endIso, lang).full}</span>
                          </div>
                          {endIso && (
                            <p className={`font-extrabold ${countdown.expired ? 'text-red-700' : countdown.days <= 2 ? 'text-orange-700' : 'text-emerald-700'}`}>
                              {tx(lang, 'Temps restant :', 'Ntango etikali :', 'Time left:')} {countdown.text}
                            </p>
                          )}
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActivationTargetUser(m.user);
                              setActivationDuration('1_MONTH');
                              setActivationStartDate(new Date().toISOString().slice(0, 10));
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'ACTIVER / PROLONGER', 'FUNGOLA / BAKISA', 'ACTIVATE / EXTEND', 'WASHA / ONGEZA')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentModalUser(m.user);
                              setPayAmountInput(String(data.subscriptionConfig.monthlyPriceCdf || 25000));
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#FFC107] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'VALIDER PAIEMENT', 'NDIMA LIFUTI', 'APPROVE PAYMENT', 'THIBITISHA MALIPO')}
                          </button>
                          {needsReminder && m.user.phone && (
                            <a
                              href={buildWhatsAppLink(reminderMsg, m.user.phone)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold inline-flex items-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{tx(lang, 'Rappel WhatsApp', 'Kobundisa WhatsApp', 'WhatsApp Reminder')}</span>
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleFounderPlanAction(m.user.id, '1_MONTH', 'DESACTIVER')}
                            className="px-3 py-1.5 rounded-xl bg-slate-200 text-slate-800 font-bold"
                          >
                            {tx(lang, 'DÉSACTIVER', 'KANGA', 'DEACTIVATE', 'ZIMA')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPermBlockTargetUser(m.user)}
                            className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-bold"
                          >
                            {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK', 'ZUIA KABISA')}
                          </button>
                          <button
                            type="button"
                            onClick={() => void openMemberDossier(m.user.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                          >
                            {tx(lang, 'FICHE COMPLÈTE', 'DOSSIER MOBIMBA', 'FULL FILE', 'JALADA KAMILI')}
                          </button>
                        </div>
                      </div>
                    );
                  })
              )}
            </div>

            {/* BANNIÈRE VÉRIFICATION FIREBASE (Sections 0 & 17) */}
            {firebaseReadinessBanner && (
              <div className="bg-emerald-50 border-2 border-emerald-500 rounded-2xl p-4 text-xs space-y-1.5">
                <p className="font-display font-black text-sm text-emerald-900 flex items-center gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                  {firebaseReadinessBanner.message}
                </p>
                <p className="font-mono-num text-[11px] text-emerald-800">
                  {firebaseReadinessBanner.details.join(' · ')}
                </p>
              </div>
            )}

            {/* SECTION 21 : [ VÉRIFIER UNE RÉCLAMATION ] — COMPARATEUR CÔTE À CÔTE */}
            <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                    <ShieldAlert className="w-5 h-5 text-[#00C2A8]" />
                    [ VÉRIFIER UNE RÉCLAMATION ]
                  </h3>
                  <p className="text-xs text-slate-600">
                    Compare en 1 page les captures soumises (abonnements) avec les SMS officiels reçus (paiements_recus) et tentatives bloquées.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCheckFirebaseReadiness()}
                  disabled={checkingFirebaseReady}
                  className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
                >
                  {checkingFirebaseReady ? 'Vérification...' : 'Vérifier État Firebase'}
                </button>
              </div>

              <form onSubmit={handleSearchReclamation} className="flex flex-wrap gap-2 text-xs">
                <input
                  type="text"
                  value={reclamationQuery}
                  onChange={(e) => setReclamationQuery(e.target.value)}
                  placeholder="Numéro de téléphone (+243...) ou Référence SMS (DL156..., CI26...)"
                  className="flex-1 min-w-[240px] rounded-xl border border-slate-300 px-3.5 py-2.5 font-mono-num font-bold"
                />
                <button
                  type="submit"
                  disabled={reclamationBusy}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black hover:bg-[#0A2A5E] disabled:opacity-60"
                >
                  {reclamationBusy ? 'Recherche...' : 'RECHERCHER'}
                </button>
              </form>

              {reclamationResult && (
                <div className="space-y-4 pt-2">
                  {/* Bannière Verdict Automatique */}
                  <div
                    className={`rounded-2xl border-2 p-4 text-xs flex flex-wrap items-center justify-between gap-3 ${
                      reclamationResult.suggestedVerdict === 'VRAI'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950'
                        : 'bg-red-50 border-red-500 text-red-950'
                    }`}
                  >
                    <div>
                      <p className="font-display font-black text-sm">
                        {reclamationResult.suggestedVerdict === 'VRAI'
                          ? "🟢 C'EST VRAI - PAIEMENT CONFIRMÉ"
                          : "🔴 C'EST FAUX - AUCUNE PREUVE"}
                      </p>
                      <p className="text-[11px] mt-0.5">
                        Recherche : <strong>{reclamationResult.query}</strong> · {reclamationResult.leftAbonnements.length} abonnement(s) soumis ·{' '}
                        {reclamationResult.rightPaiementsRecus.length} SMS officiel(s) reçu(s) · {reclamationResult.blockedAttempts.length} tentative(s) bloquée(s)
                      </p>
                    </div>
                  </div>

                  {/* Comparaison Côte à Côte en 1 page */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                    {/* COLONNE GAUCHE : abonnements + capture */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                      <h4 className="font-display font-black text-sm text-[#071A3E]">
                        COLONNE GAUCHE · Soumissions Client (abonnements)
                      </h4>
                      {reclamationResult.leftAbonnements.length === 0 ? (
                        <p className="text-slate-500">Aucune capture d&apos;abonnement trouvée pour cette recherche.</p>
                      ) : (
                        reclamationResult.leftAbonnements.map((abo) => (
                          <div key={abo.id} className="bg-white rounded-xl border border-slate-200 p-3 space-y-1.5">
                            <p className="font-black text-[#071A3E]">
                              {abo.providerName} · {abo.operator} · {formatSpaced(abo.paidAmountCdf ?? abo.amountCdf)} CDF
                            </p>
                            <p className="font-mono-num text-[11px]">
                              Réf : <strong>{abo.transactionRef}</strong> · Tél : <strong>{abo.payerPhone || '-'}</strong> · Statut :{' '}
                              <strong>{abo.status}</strong>
                            </p>
                            <p className="text-[11px] text-slate-600">{abo.triageLabel || abo.ocrSummary || ''}</p>
                            {abo.proofDataUrl && (
                              <button
                                type="button"
                                onClick={() => {
                                  setCapturePreviewPayment(abo);
                                  setCaptureZoomed(false);
                                }}
                                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold text-[11px]"
                              >
                                <ZoomIn className="w-3.5 h-3.5 text-[#00C2A8]" />
                                Voir / Zoomer Capture
                              </button>
                            )}
                          </div>
                        ))
                      )}
                    </div>

                    {/* COLONNE DROITE : paiements_recus (SMS Android) + tentatives bloquées */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                      <h4 className="font-display font-black text-sm text-[#071A3E]">
                        COLONNE DROITE · SMS Officiels Reçus (paiements_recus)
                      </h4>
                      {reclamationResult.rightPaiementsRecus.length === 0 ? (
                        <p className="text-red-700 font-bold">
                          Aucun SMS officiel Mobile Money trouvé dans paiements_recus pour ce numéro ou cette référence.
                        </p>
                      ) : (
                        reclamationResult.rightPaiementsRecus.map((sms) => (
                          <div key={sms.id} className="bg-emerald-50 rounded-xl border border-emerald-300 p-3 space-y-1">
                            <p className="font-black text-emerald-950">
                              🟢 {formatSpaced(sms.montant ?? sms.amountCdf ?? 0)} CDF · {sms.operateur || sms.operator} · Réf : {sms.reference || sms.transactionRef}
                            </p>
                            <p className="font-mono-num text-[11px] text-emerald-900">
                              Payeur : {sms.numeroPayeur || sms.senderPhone || '-'} · Date : {sms.date} {sms.heure} ({sms.source})
                            </p>
                            {sms.rawMessage && <p className="text-[10px] text-emerald-800">{sms.rawMessage}</p>}
                          </div>
                        ))
                      )}
                      {reclamationResult.blockedAttempts.length > 0 && (
                        <div className="pt-2 space-y-1.5">
                          <p className="font-black text-red-700 text-[11px]">Tentatives bloquées associées :</p>
                          {reclamationResult.blockedAttempts.map((blk) => (
                            <div key={blk.id} className="bg-red-50 border border-red-200 rounded-xl p-2.5 text-[11px] text-red-900">
                              <strong>{blk.reasonCode}</strong> · Réf {blk.transactionRef} · {blk.detail}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Notes & Boutons d'action Admin */}
                  <div className="space-y-3 text-xs">
                    <input
                      type="text"
                      value={reclamationNotes}
                      onChange={(e) => setReclamationNotes(e.target.value)}
                      placeholder="Note de décision Admin (enregistrée dans reclamations)..."
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={reclamationBusy}
                        onClick={() => void handleResolveReclamation('VRAI', true)}
                        className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black disabled:opacity-60"
                      >
                        [ APPROUVER - ACTIVER LE COMPTE ]
                      </button>
                      <button
                        type="button"
                        disabled={reclamationBusy}
                        onClick={() => void handleResolveReclamation('FAUX', false)}
                        className="px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black disabled:opacity-60"
                      >
                        [ GARDER BLOQUÉ ]
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const targetAbo = reclamationResult.leftAbonnements[0];
                          const targetSms = reclamationResult.exactSmsMatch || reclamationResult.rightPaiementsRecus[0];
                          const msg =
                            reclamationResult.suggestedVerdict === 'VRAI' && targetSms
                              ? `NAYOPRO — Confirmation : Paiement ${formatSpaced(targetSms.montant ?? targetSms.amountCdf ?? 0)} CDF (Réf ${targetSms.reference || targetSms.transactionRef}) bien reçu. Compte en cours d'activation.`
                              : `NAYOPRO — Preuve officielle : Aucun SMS Mobile Money reçu sur les comptes NAYOPRO pour ${reclamationResult.query}${targetAbo?.transactionRef ? ` (Réf ${targetAbo.transactionRef})` : ''}. Captures soumises : ${reclamationResult.leftAbonnements.length}, SMS reçus : ${reclamationResult.rightPaiementsRecus.length}.`;
                          setReclamationProofPreview(msg);
                        }}
                        className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black"
                      >
                        [ MONTRER LA PREUVE AU CLIENT ]
                      </button>
                    </div>

                    {reclamationProofPreview && (
                      <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2.5">
                        <p className="font-bold text-[#00C2A8]">Preuve formatée prête à envoyer au client :</p>
                        <pre className="whitespace-pre-wrap text-[11px] font-mono-num text-slate-100">{reclamationProofPreview}</pre>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (navigator.clipboard) {
                                void navigator.clipboard.writeText(reclamationProofPreview);
                                notifySuccess('Preuve copiée dans le presse-papiers.');
                              }
                            }}
                            className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold"
                          >
                            Copier le texte
                          </button>
                          {(reclamationResult.matchedUser?.phone || reclamationResult.leftAbonnements[0]?.payerPhone) && (
                            <a
                              href={buildWhatsAppLink(
                                reclamationProofPreview,
                                reclamationResult.matchedUser?.phone || reclamationResult.leftAbonnements[0]?.payerPhone || ''
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black inline-flex items-center gap-1.5"
                            >
                              <MessageCircle className="w-4 h-4" />
                              Envoyer sur WhatsApp
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Historique récent des réclamations */}
              {(() => {
                const recMap = new Map<string, ReclamationRecord>();
                for (const r of data.reclamations || []) recMap.set(r.id, r);
                for (const r of firestoreReclamations) recMap.set(r.id, r);
                const recList = Array.from(recMap.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
                if (recList.length === 0) return null;
                return (
                  <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                    <p className="font-extrabold text-[#071A3E]">Historique des réclamations ({recList.length})</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {recList.slice(0, 6).map((rec) => (
                        <div key={rec.id} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-[#071A3E] truncate">
                              {rec.providerName || rec.searchQuery} {rec.transactionRef ? `· ${rec.transactionRef}` : ''}
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">{rec.notes}</p>
                          </div>
                          <span
                            className={`px-2 py-0.5 rounded font-black text-[10px] shrink-0 ${
                              rec.verdict === 'VRAI' ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                            }`}
                          >
                            {rec.verdict}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>

            {/* SECTION 20 : BASE paiements_recus (PRÊT POUR FUTURE APP LECTEUR SMS ANDROID) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-black text-sm text-[#071A3E]">
                    Base SMS Reçus (paiements_recus) · Prêt pour App Lecteur SMS Android
                  </h3>
                  <p className="text-[11px] text-slate-600">
                    Webhook : <code className="font-mono-num bg-slate-100 px-1.5 py-0.5 rounded">POST /api/webhooks/sms-payment</code> — Ne bloque jamais les transferts personnels sans abonnement.
                  </p>
                </div>
              </div>

              <form onSubmit={handleSavePaiementRecu} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                <input
                  type="number"
                  min={100}
                  value={smsMontantInput}
                  onChange={(e) => setSmsMontantInput(e.target.value)}
                  placeholder="Montant CDF (ex: 10000)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={smsRefInput}
                  onChange={(e) => setSmsRefInput(e.target.value)}
                  placeholder="Référence SMS"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num uppercase"
                />
                <input
                  type="text"
                  value={smsPayeurInput}
                  onChange={(e) => setSmsPayeurInput(e.target.value)}
                  placeholder="Numéro payeur"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={smsOpInput}
                  onChange={(e) => setSmsOpInput(e.target.value as PaymentOperator)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="M-Pesa">M-Pesa</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Airtel Money">Airtel Money</option>
                </select>
                <button
                  type="submit"
                  disabled={smsSaving}
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black hover:bg-[#00b098] disabled:opacity-60"
                >
                  {smsSaving ? 'Enregistrement...' : 'Enregistrer SMS'}
                </button>
                <input
                  type="text"
                  value={smsRawInput}
                  onChange={(e) => setSmsRawInput(e.target.value)}
                  placeholder="Ou collez le SMS brut complet Mobile Money (extraction auto montant / réf / payeur)..."
                  className="sm:col-span-2 lg:col-span-5 rounded-xl border border-slate-300 px-3 py-2"
                />
              </form>

              {(() => {
                const smsMap = new Map<string, PaiementRecu>();
                for (const s of data.paiementsRecus || []) smsMap.set(s.id, s);
                for (const s of firestorePaiementsRecus) smsMap.set(s.id, s);
                const allSms = Array.from(smsMap.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
                if (allSms.length === 0) {
                  return <p className="text-slate-500">Aucun SMS enregistré dans paiements_recus pour le moment.</p>;
                }
                return (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {allSms.slice(0, 12).map((sms) => (
                      <div key={sms.id} className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 flex items-center justify-between gap-2">
                        <div>
                          <p className="font-black text-[#071A3E] font-mono-num">
                            {formatSpaced(sms.montant ?? sms.amountCdf ?? 0)} CDF · {sms.operateur || sms.operator} · Réf {sms.reference || sms.transactionRef}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            Payeur : {sms.numeroPayeur || '-'} · {sms.date} {sms.heure}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded font-black text-[10px] ${
                            sms.matchedAbonnementId
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {sms.matchedAbonnementId ? '🟢 Croisé' : 'Libre'}
                        </span>
                      </div>
                    ))}
                  </div>
                );
              })()}
            </div>
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 3 : DEVIS (NAYO-DEV) */}
      {/* ================================================================ */}
      {menu === 'quotes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowArchivedQuotes((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#071A3E]"
              >
                {showArchivedQuotes
                  ? tx(lang, 'Masquer archivés', 'Bomba oyo ebombami', 'Hide archived', 'Ficha zilizohifadhiwa')
                  : tx(lang, 'Voir aussi archivés', 'Tala mpe oyo ebombami', 'Show archived too', 'Onyesha zilizohifadhiwa')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateQuote((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {tx(lang, 'Créer un Devis', 'Sala Devis', 'Create Quote', 'Unda Nukuu')}
            </button>
          </div>

          {showCreateQuote && (
            <form onSubmit={handleCreateQuoteSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Nouveau Devis Admin', 'Devis ya Sika Admin', 'New Admin Quote', 'Nukuu Mpya ya Admin')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <select
                  value={newQuoteClientId}
                  onChange={(e) => setNewQuoteClientId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Client (optionnel)', 'Client (soki olingi)', 'Client (optional)', 'Mteja (hiari)')}</option>
                  {nonAdminUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.matricule || u.phone})
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={newQuoteProviderId}
                  onChange={(e) => setNewQuoteProviderId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Choisir Prestataire *', 'Pona Expert *', 'Choose Provider *', 'Chagua Mtoa Huduma *')}</option>
                  {data.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.profession})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newQuoteService}
                  onChange={(e) => setNewQuoteService(e.target.value)}
                  placeholder={tx(lang, 'Service *', 'Mosala *', 'Service *', 'Huduma *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  value={newQuoteAmount}
                  onChange={(e) => setNewQuoteAmount(e.target.value)}
                  placeholder={tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <input
                type="text"
                value={newQuoteDesc}
                onChange={(e) => setNewQuoteDesc(e.target.value)}
                placeholder={tx(lang, 'Description du travail...', 'Ndimbola ya mosala...', 'Work description...', 'Maelezo ya kazi...')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold">
                {tx(lang, 'Enregistrer Devis', 'Bomba Devis', 'Save Quote', 'Hifadhi Nukuu')}
              </button>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-3 px-4">{tx(lang, 'Numéro', 'Numéro', 'Number', 'Nambari')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Demandeur (Client)', 'Mosɛngi (Client)', 'Client', 'Mteja')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Prestataire', 'Expert', 'Provider', 'Mtoa Huduma')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Service', 'Mosala', 'Service', 'Huduma')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Montant', 'Motango', 'Amount', 'Kiasi')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Date & Statut', 'Mokolo & Statut', 'Date & Status', 'Tarehe & Hali')}</th>
                    <th className="py-3 px-4 text-right">{tx(lang, 'Actions', 'Misala', 'Actions', 'Vitendo')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredQuotes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        {tx(lang, 'Aucun devis enregistré.', 'Devis moko te.', 'No quotes recorded.', 'Hakuna nukuu.')}
                      </td>
                    </tr>
                  ) : (
                    filteredQuotes.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-num font-extrabold text-[#071A3E] whitespace-nowrap">
                          {q.quoteNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{q.clientName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {q.clientMatricule} · {q.clientPhone}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{q.providerName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {q.providerMatricule || '-'}
                            {data.providers.find((p) => p.id === q.providerId)?.phone
                              ? ` · ${data.providers.find((p) => p.id === q.providerId)?.phone}`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4">{q.service}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {q.proposal?.totalCdf ? (
                            <MultiPrice amountCdf={q.proposal.totalCdf} size="xs" />
                          ) : Number(q.budgetCdf) > 0 ? (
                            <MultiPrice amountCdf={Number(q.budgetCdf)} size="xs" />
                          ) : (
                            q.budgetCdf || tx(lang, 'En attente prix', 'Ekozela talo', 'Awaiting price', 'Inasubiri bei')
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[11px] text-[#071A3E]">
                            {q.status}
                          </span>
                          <p className="text-[11px] text-slate-500 font-mono-num mt-1">
                            {new Date(q.createdAt).toLocaleDateString('fr-FR')}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQuoteDetailModal(q)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold text-[#071A3E]"
                            >
                              {tx(lang, 'VOIR LE DEVIS', 'TALA DEVIS', 'VIEW QUOTE', 'TAZAMA NUKUU')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleConvertQuoteToInvoice(q)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold"
                            >
                              {tx(lang, 'TRANSFORMER EN FACTURE', 'KOMA FACTURE', 'CONVERT TO INVOICE', 'BADILI KUWA ANKARA')}
                            </button>
                            <button
                              type="button"
                              disabled={isLocked(`dl-quote-${q.id}`)}
                              onClick={() =>
                                void runLocked(
                                  `dl-quote-${q.id}`,
                                  () => {
                                    downloadHtmlDocument(
                                      buildOfficialQuoteHtml(q, settingsForm),
                                      `${q.quoteNumber || q.id}.html`
                                    );
                                  },
                                  { minSpinnerMs: 280 }
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white text-[11px] font-bold disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              <BusyLabel
                                busy={isLocked(`dl-quote-${q.id}`)}
                                label="PDF / HTML"
                                loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                                icon={<Download className="w-3 h-3" />}
                              />
                            </button>
                            <a
                              href={buildWhatsAppLink(
                                `Devis officiel NAYOPRO ${q.quoteNumber || q.id} · Service: ${q.service} · Client: ${q.clientName}`,
                                q.clientPhone
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold"
                            >
                              WHATSAPP
                            </a>
                            <button
                              type="button"
                              onClick={() => setQuotePhotosModal(q)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-800"
                            >
                              {tx(lang, 'PHOTOS', 'BAPHOTO', 'PHOTOS', 'PICHA')} ({q.photosDataUrls?.length || 0})
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuoteCallPairModal(q)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-[#071A3E] text-[11px] font-extrabold"
                            >
                              {tx(lang, 'APPELER LES 2', 'BENGA BABALE', 'CALL BOTH', 'PIGA WOTE 2')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void api.adminArchiveQuote(q.id, !q.archived).then(() => {
                                  setActionNotice(q.archived ? tx(lang, 'Devis restauré.', 'Devis ezongi.', 'Quote restored.', 'Nukuu imerejeshwa.') : tx(lang, 'Devis archivé.', 'Devis ebombami.', 'Quote archived.', 'Nukuu imehifadhiwa.'));
                                  loadOverview();
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 text-[11px] font-bold"
                            >
                              <Archive className="w-3 h-3" />
                              {q.archived ? tx(lang, 'Restaurer', 'Zongisa', 'Restore', 'Rejesha') : tx(lang, 'ARCHIVER', 'BOMBA', 'ARCHIVE', 'HIFADHI')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 4 : FACTURES + PAIEMENTS (NAYO-FAC + ABONNEMENTS) */}
      {/* ================================================================ */}
      {menu === 'invoices' && (
        <div className="space-y-5">
          {/* Totaux par Jour / Semaine / Mois */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, "Factures Aujourd'hui", 'Factures Lelo', 'Invoices Today', 'Ankara Leo')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(invoiceTotals.todayCdf, 'CDF')}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Factures 7 Derniers Jours', 'Factures Mikolo 7', 'Invoices Last 7 Days', 'Ankara Siku 7')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(invoiceTotals.weekCdf, 'CDF')}
              </p>
            </div>
            <div className="bg-[#00C2A8]/15 rounded-2xl border border-[#00C2A8] p-4">
              <p className="text-[11px] font-extrabold text-[#071A3E]">{tx(lang, 'Factures Ce Mois', 'Factures Sanza oyo', 'Invoices This Month', 'Ankara Mwezi Huu')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(invoiceTotals.monthCdf, 'CDF')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowArchivedInvoices((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#071A3E]"
              >
                {showArchivedInvoices ? tx(lang, 'Masquer archivées', 'Bomba oyo ebombami', 'Hide archived', 'Ficha zilizohifadhiwa') : tx(lang, 'Voir factures archivées', 'Tala factures ebombami', 'View archived invoices', 'Tazama ankara zilizohifadhiwa')}
              </button>
              <button
                type="button"
                onClick={() => setShowInvoiceTemplateEditor((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-[#071A3E]"
              >
                {showInvoiceTemplateEditor ? tx(lang, 'Fermer Modèle Officiel', 'Kanga Modèle', 'Close Official Template', 'Funga Kiolezo') : tx(lang, 'Logo, Adresse & Cachet Facture', 'Logo, Adresi & Cachet Facture', 'Invoice Logo, Address & Stamp', 'Nembo, Anwani & Muhuri')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateInvoice((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {tx(lang, 'Créer une Facture', 'Sala Facture', 'Create Invoice', 'Unda Ankara')}
            </button>
          </div>

          {showInvoiceTemplateEditor && (
            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Modèle Facture & Devis Officiels (Logo + Cachet + Coordonnées)', 'Modèle Facture & Devis ya Leta (Logo + Cachet)', 'Official Invoice & Quote Template', 'Kiolezo Rasmi cha Ankara & Nukuu')}
                </h3>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                >
                  {savingSettings ? tx(lang, 'Sauvegarde...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...') : tx(lang, 'Enregistrer Modèle', 'Bomba Modèle', 'Save Template', 'Hifadhi Kiolezo')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={settingsForm.invoiceCompanyName || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceCompanyName: e.target.value })}
                  placeholder={tx(lang, 'Nom entreprise (ex. NAYOPRO RDC)', 'Kombo ya entreprise', 'Company name (e.g. NAYOPRO DRC)', 'Jina la kampuni')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={settingsForm.invoiceAddress || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceAddress: e.target.value })}
                  placeholder={tx(lang, 'Adresse officielle Kinshasa / RDC', 'Adresi ya Kinshasa / RDC', 'Official Address Kinshasa / DRC', 'Anwani Rasmi')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={settingsForm.invoiceWhatsapp || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceWhatsapp: e.target.value })}
                  placeholder={tx(lang, 'WhatsApp officiel sur facture', 'WhatsApp na facture', 'Official WhatsApp on invoice', 'WhatsApp kwenye ankara')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={settingsForm.invoiceSignatureLabel || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceSignatureLabel: e.target.value })}
                  placeholder={tx(lang, 'Libellé signature / cachet', 'Makomi ya cachet', 'Signature / stamp label', 'Maandishi ya muhuri')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 inline-flex items-center gap-2 cursor-pointer bg-slate-50 font-bold">
                  <Upload className="w-4 h-4 text-[#00C2A8]" />
                  <span>{settingsForm.invoiceStampDataUrl ? tx(lang, 'Cachet officiel importé ✓', 'Cachet etiami ✓', 'Official stamp uploaded ✓', 'Muhuri umepakiwa ✓') : tx(lang, 'Importer image Cachet / Tampon (optionnel)', 'Tia photo ya Cachet (soki olingi)', 'Upload Stamp image (optional)', 'Pakia picha ya Muhuri')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      readFileAsDataUrl(e.target.files?.[0] || null, 1_500_000, (url) =>
                        setSettingsForm({ ...settingsForm, invoiceStampDataUrl: url })
                      )
                    }
                  />
                </label>
                {settingsForm.invoiceStampDataUrl && (
                  <img
                    src={settingsForm.invoiceStampDataUrl}
                    alt="Aperçu cachet"
                    className="h-12 object-contain rounded-lg border border-slate-200 p-1 bg-white"
                  />
                )}
              </div>
            </form>
          )}

          {showCreateInvoice && (
            <form onSubmit={handleCreateInvoiceSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Nouvelle Facture NAYO-FAC', 'Facture ya Sika NAYO-FAC', 'New NAYO-FAC Invoice', 'Ankara Mpya')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                <select
                  value={newInvClientId}
                  onChange={(e) => setNewInvClientId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Payeur (optionnel)', 'Mofuti (soki olingi)', 'Payer (optional)', 'Mlipaji (hiari)')}</option>
                  {nonAdminUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.matricule || u.phone})
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={newInvProviderId}
                  onChange={(e) => setNewInvProviderId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Bénéficiaire *', 'Mozwi *', 'Recipient *', 'Mpokeaji *')}</option>
                  {data.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newInvService}
                  onChange={(e) => setNewInvService(e.target.value)}
                  placeholder={tx(lang, 'Service / Article *', 'Mosala / Eloko *', 'Service / Item *', 'Huduma / Bidhaa *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  value={newInvQty}
                  onChange={(e) => setNewInvQty(e.target.value)}
                  placeholder={tx(lang, 'Qté', 'Motango', 'Qty', 'Idadi')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={newInvAmount}
                  onChange={(e) => setNewInvAmount(e.target.value)}
                  placeholder={tx(lang, 'Total CDF *', 'Nyonso CDF *', 'Total CDF *', 'Jumla CDF *')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={newInvMode}
                  onChange={(e) => setNewInvMode(e.target.value as typeof newInvMode)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="Mobile Money">Mobile Money</option>
                  <option value="Espèces">{tx(lang, 'Espèces', 'Mbongo na maboko', 'Cash', 'Taslimu')}</option>
                  <option value="Transfert Bancaire">{tx(lang, 'Transfert Bancaire', 'Banque', 'Bank Transfer', 'Benki')}</option>
                </select>
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold">
                {tx(lang, 'Créer la Facture', 'Sala Facture', 'Create Invoice', 'Unda Ankara')}
              </button>
            </form>
          )}

          {/* Tableau Factures (Archive uniquement — jamais supprimable) */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-3 px-4">{tx(lang, 'Numéro Facture', 'Numéro Facture', 'Invoice No.', 'Namba ya Ankara')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Payeur (Client)', 'Mofuti (Client)', 'Payer (Client)', 'Mlipaji')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Bénéficiaire', 'Mozwi', 'Provider', 'Mpokeaji')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Montant & Mode', 'Motango & Ndenge', 'Amount & Method', 'Kiasi & Njia')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Photo Fin / Date', 'Photo Suka / Mokolo', 'Completion Photo / Date', 'Picha / Tarehe')}</th>
                    <th className="py-3 px-4 text-right">{tx(lang, 'Actions', 'Misala', 'Actions', 'Vitendo')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        {tx(lang, 'Aucune facture enregistrée.', 'Facture moko te.', 'No invoices recorded.', 'Hakuna ankara.')}
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-num font-extrabold text-[#071A3E]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{inv.clientName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">{inv.clientMatricule}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{inv.providerName}</p>
                          <p className="text-[11px] text-slate-500">{inv.service}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <MultiPrice amountCdf={inv.amountCdf} size="xs" />
                          <p className="text-[11px] text-slate-500 mt-0.5">{inv.paymentMethod || 'Mobile Money'}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {inv.afterPhotos && inv.afterPhotos.length > 0 && (
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold mr-1">
                              {tx(lang, 'Photo travail ✓', 'Photo ya mosala ✓', 'Work photo ✓', 'Picha ya kazi ✓')}
                            </span>
                          )}
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {new Date(inv.createdAt).toLocaleDateString('fr-FR')}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInvoicePdfModal(inv)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white text-[11px] font-bold"
                            >
                              {tx(lang, 'VOIR FACTURE PDF', 'TALA FACTURE PDF', 'VIEW PDF INVOICE', 'TAZAMA PDF')}
                            </button>
                            <button
                              type="button"
                              disabled={isLocked(`dl-inv-${inv.id}`)}
                              onClick={() =>
                                void runLocked(
                                  `dl-inv-${inv.id}`,
                                  () => downloadInvoiceHtml(inv),
                                  { minSpinnerMs: 280 }
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              <BusyLabel
                                busy={isLocked(`dl-inv-${inv.id}`)}
                                label={tx(lang, 'TÉLÉCHARGER', 'ZWA', 'DOWNLOAD', 'PAKUA')}
                                loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                                icon={<Download className="w-3 h-3" />}
                              />
                            </button>
                            <a
                              href={buildWhatsAppLink(
                                `Facture officielle NAYOPRO ${inv.invoiceNumber}\nClient : ${inv.clientName}\nService : ${inv.service}\nTotal : ${formatSingleCurrency(inv.amountCdf, 'CDF')}\nMode : ${inv.paymentMethod}`,
                                inv.clientPhone
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold"
                            >
                              WHATSAPP
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                void api.adminArchiveInvoice(inv.id, !inv.archived).then(() => {
                                  setActionNotice(inv.archived ? tx(lang, 'Facture restaurée.', 'Facture ezongi.', 'Invoice restored.', 'Ankara imerejeshwa.') : tx(lang, 'Facture archivée.', 'Facture ebombami.', 'Invoice archived.', 'Ankara imehifadhiwa.'));
                                  loadOverview();
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 text-[11px] font-bold"
                            >
                              {inv.archived ? tx(lang, 'Restaurer', 'Zongisa', 'Restore', 'Rejesha') : tx(lang, 'ARCHIVER', 'BOMBA', 'ARCHIVE', 'HIFADHI')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Paiements Abonnements reçus */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Paiements Abonnements & Reçus', 'Mafuti ya Abonnements & Ba Reçus', 'Subscription Payments & Receipts', 'Malipo ya Usajili & Risiti')} ({data.payments.length})
            </h2>
            <div className="space-y-2">
              {data.payments.map((pay) => {
                const prov = data.providers.find((p) => p.id === pay.providerId);
                return (
                  <div
                    key={pay.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {pay.providerName} · {formatSingleCurrency(pay.paidAmount ?? pay.amountCdf, pay.currency ?? 'CDF')} ({pay.operator})
                      </p>
                      <p className="text-slate-500 font-mono-num">
                        {tx(lang, 'Réf:', 'Réf:', 'Ref:', 'Kumb:')} {pay.transactionRef} · {tx(lang, 'Reçu:', 'Reçu:', 'Receipt:', 'Risiti:')} {pay.receiptCode} · {tx(lang, 'Statut:', 'Statut:', 'Status:', 'Hali:')} <strong>{pay.status}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {prov && (
                        <button
                          type="button"
                          onClick={() =>
                            setProofModalProvider({
                              provider: prov,
                              payments: data.payments.filter((p) => p.providerId === prov.id),
                            })
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-[#071A3E]"
                        >
                          {tx(lang, 'VOIR PREUVE', 'TALA PREUVE', 'VIEW PROOF', 'TAZAMA UTHIBITISHO')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 6 : COMMANDES MATÉRIAUX (NAYO-CMD-XXX) */}
      {/* ================================================================ */}
      {menu === 'orders-market' && (() => {
        const orders = (data.materialOrders || []).filter((o) => {
          if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
          return matchesSearch([o.orderNumber, o.clientName, o.clientPhone, o.clientMatricule, o.materialName, o.commune]);
        });
        const statusColor = (st: MaterialOrderStatus) => {
          if (st === 'LIVRÉE' || st === 'Confirmée') return 'bg-emerald-100 text-emerald-900 border-emerald-300';
          if (st === 'EN LIVRAISON') return 'bg-sky-100 text-sky-900 border-sky-300';
          if (st === 'EN PRÉPARATION') return 'bg-indigo-100 text-indigo-900 border-indigo-300';
          if (st === 'ANNULÉE') return 'bg-red-100 text-red-900 border-red-300';
          return 'bg-amber-100 text-amber-950 border-amber-300';
        };
        return (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                  <Package className="w-5 h-5 text-[#00C2A8]" />
                  {tx(lang, 'Gestion des Commandes Matériaux', 'Bokambi ba Commandes ya Biloko', 'Material Orders Management', 'Usimamizi wa Maagizo ya Vifaa')} ({orders.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(lang, 'Suivi en temps réel · Alerte WhatsApp automatique · Mise à jour livraison en 1 clic.', 'Botali ya sikoyo · Sango WhatsApp · Kobongisa livraison mbala moko.', 'Live tracking · Auto WhatsApp alert · 1-click delivery update.', 'Ufuatiliaji wa moja kwa moja · Tahadhari za WhatsApp.')}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(['ALL', 'EN ATTENTE', 'EN PRÉPARATION', 'EN LIVRAISON', 'LIVRÉE', 'ANNULÉE'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl font-extrabold border ${
                      orderStatusFilter === st
                        ? 'bg-[#071A3E] text-white border-[#071A3E]'
                        : 'bg-slate-50 text-[#071A3E] border-slate-200'
                    }`}
                  >
                    {st === 'ALL' ? tx(lang, 'TOUTES', 'NYONSO', 'ALL', 'ZOTE') : st}
                  </button>
                ))}
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                {tx(lang, 'Aucune commande matériaux dans ce filtre.', 'Commande moko te awa.', 'No material orders in this filter.', 'Hakuna agizo katika kichujio hiki.')}
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => (
                  <div key={ord.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs shadow-sm">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num font-extrabold text-sm text-[#071A3E]">
                            {ord.orderNumber || ord.id}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-lg border font-extrabold text-[10px] ${statusColor(ord.status)}`}>
                            {ord.status}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono-num">
                            {formatDateTimeFr(ord.createdAt)}
                          </span>
                        </div>
                        <p className="font-bold text-slate-900">
                          {ord.materialName} · {tx(lang, 'Qté', 'Motango', 'Qty', 'Idadi')} : {ord.quantity} × {formatSingleCurrency(ord.unitPriceCdf, 'CDF')} ={' '}
                          <strong className="text-[#071A3E]">{formatSingleCurrency(ord.totalCdf, 'CDF')}</strong>
                        </p>
                        <p className="text-slate-600">
                          {tx(lang, 'Client', 'Client', 'Client', 'Mteja')} : <strong>{ord.clientName}</strong> ({ord.clientMatricule || tx(lang, 'Invité', 'Mopaya', 'Guest', 'Mgeni')}) · {tx(lang, 'Tél', 'Tél', 'Phone', 'Simu')} :{' '}
                          <span className="font-mono-num">{ord.clientPhone}</span> · {ord.province || 'Kinshasa'} / {ord.commune}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          value={ord.status}
                          onChange={(e) => void handleUpdateMaterialOrderStatus(ord, e.target.value as MaterialOrderStatus)}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-[#071A3E]"
                        >
                          <option value="EN ATTENTE">{tx(lang, 'EN ATTENTE', 'EKOZELA', 'PENDING', 'INASUBIRI')}</option>
                          <option value="EN PRÉPARATION">{tx(lang, 'EN PRÉPARATION', 'BAKO BONGISA', 'PREPARING', 'INATAYARISHWA')}</option>
                          <option value="EN LIVRAISON">{tx(lang, 'EN LIVRAISON', 'NA NZELA', 'DELIVERING', 'INASAFIRISHWA')}</option>
                          <option value="LIVRÉE">{tx(lang, 'LIVRÉE', 'EKOMI', 'DELIVERED', 'IMEWASILISHWA')}</option>
                          <option value="ANNULÉE">{tx(lang, 'ANNULÉE', 'EKATAMI', 'CANCELLED', 'IMEGHAIRIWA')}</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setOrderDetailModal(ord)}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-300 font-bold text-[#071A3E]"
                        >
                          {tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}
                        </button>
                        <a
                          href={`tel:${ord.clientPhone.replace(/[^\d+]/g, '')}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                        >
                          <Phone className="w-3 h-3 text-[#00C2A8]" />
                          {tx(lang, 'APPELER CLIENT', 'BENGA CLIENT', 'CALL CLIENT', 'PIGA MTEJA')}
                        </a>
                        <a
                          href={buildWhatsAppLink(
                            ord.whatsappAlertMessage ||
                              `Bonjour ${ord.clientName}, suivi de votre commande ${ord.orderNumber || ord.id} (${ord.materialName}) : statut ${ord.status}.`,
                            ord.clientPhone
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                        >
                          WHATSAPP
                        </a>
                        {ord.status !== 'LIVRÉE' && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateMaterialOrderStatus(ord, 'LIVRÉE')}
                            className="px-2.5 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'MARQUER LIVRÉE', 'EKOMI', 'MARK DELIVERED', 'WEKA IMEFIKA')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 7 : LOCATION ENGINS BTP + CALENDRIER SANS CHEVAUCHEMENT */}
      {/* ================================================================ */}
      {menu === 'machinery' && (() => {
        const fleet = data.machineryFleet || [];
        const rentals = data.machineryRentals || [];
        const alerts = data.machineryExpiryAlerts || [];
        return (
          <div className="space-y-5">
            {alerts.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2 text-xs">
                <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-700" />
                  {tx(lang, 'Location se termine demain', 'Location ekosila lobi', 'Rental ending tomorrow', 'Ukodishaji unakwisha kesho')} ({alerts.length})
                </p>
                {alerts.map((al) => (
                  <p key={al.rentalId} className="text-amber-950 font-semibold">
                    • {al.message} — {tx(lang, 'Client', 'Client', 'Client', 'Mteja')} : {al.clientName} ({al.rentalNumber})
                  </p>
                ))}
              </div>
            )}

            <form onSubmit={handleCreateMachinery} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, 'Ajouter un Engin BTP (Grue, Bétonnière, Camion Benne, Tracteur...)', 'Bakisa Engin BTP (Grue, Bétonnière, Camion, Tracteur...)', 'Add Construction Equipment (Crane, Mixer, Dump Truck, Tractor...)', 'Ongeza Mtambo wa Ujenzi')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newMachName}
                  onChange={(e) => setNewMachName(e.target.value)}
                  placeholder={tx(lang, "Nom de l'engin (ex. Camion Benne 20T) *", 'Kombo ya engin *', 'Equipment name (e.g. Dump Truck 20T) *', 'Jina la mtambo *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={newMachCategory}
                  onChange={(e) => setNewMachCategory(e.target.value as MachineryItem['category'])}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="Grue">{tx(lang, 'Grue', 'Grue', 'Crane', 'Kreni')}</option>
                  <option value="Bétonnière">{tx(lang, 'Bétonnière', 'Bétonnière', 'Concrete Mixer', 'Kichanganya Zege')}</option>
                  <option value="Camion Benne">{tx(lang, 'Camion Benne', 'Camion Benne', 'Dump Truck', 'Lori la Mchanga')}</option>
                  <option value="Tracteur">{tx(lang, 'Tracteur', 'Tracteur', 'Tractor', 'Trekta')}</option>
                  <option value="Groupe Électrogène">{tx(lang, 'Groupe Électrogène', 'Groupe', 'Generator', 'Jenereta')}</option>
                  <option value="Autre Engin">{tx(lang, 'Autre Engin', 'Engin mosusu', 'Other Equipment', 'Mtambo Mwingine')}</option>
                </select>
                <input
                  type="number"
                  required
                  min={1000}
                  value={newMachDayPrice}
                  onChange={(e) => setNewMachDayPrice(e.target.value)}
                  placeholder={tx(lang, 'Prix / Jour (CDF) *', 'Talo / Mokolo (CDF) *', 'Price / Day (CDF) *', 'Bei / Siku (CDF) *')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={newMachHourPrice}
                  onChange={(e) => setNewMachHourPrice(e.target.value)}
                  placeholder={tx(lang, 'Prix / Heure (CDF)', 'Talo / Ngonga (CDF)', 'Price / Hour (CDF)', 'Bei / Saa (CDF)')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={newMachProvince}
                  onChange={(e) => {
                    setNewMachProvince(e.target.value);
                    setNewMachCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newMachCommune}
                  onChange={(e) => setNewMachCommune(e.target.value)}
                  placeholder={tx(lang, 'Commune', 'Komini', 'Municipality', 'Wilaya')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={newMachDesc}
                  onChange={(e) => setNewMachDesc(e.target.value)}
                  placeholder={tx(lang, 'Capacité / Carburant / Détails', 'Makasi / Essence / Détails', 'Capacity / Fuel / Details', 'Uwezo / Mafuta / Maelezo')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50">
                  <Upload className="w-4 h-4 text-[#00C2A8]" />
                  <span>{newMachPhoto ? tx(lang, 'Photo engin chargée ✓', 'Photo engin etiami ✓', 'Photo uploaded ✓', 'Picha imepakiwa ✓') : tx(lang, 'Photo réelle engin', 'Photo ya solo ya engin', 'Real equipment photo', 'Picha halisi ya mtambo')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await compressImageFile(f, 960, 0.8);
                      setNewMachPhoto(url);
                    }}
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newMachOperator}
                    onChange={(e) => setNewMachOperator(e.target.checked)}
                    className="accent-[#00C2A8]"
                  />
                  {tx(lang, 'Chauffeur / Opérateur inclus', 'Shofele / Opérateur akotisami', 'Driver / Operator included', 'Dereva / Mwendeshaji amejumuishwa')}
                </label>
                <button
                  type="submit"
                  disabled={creatingMach}
                  className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                >
                  {creatingMach ? tx(lang, 'Ajout...', 'Ezali kobakisa...', 'Adding...', 'Inaongeza...') : tx(lang, '+ Ajouter Engin', '+ Bakisa Engin', '+ Add Equipment', '+ Ongeza Mtambo')}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {fleet.map((eng) => {
                const badgeCls =
                  eng.status === 'DISPO'
                    ? 'bg-emerald-100 text-emerald-900'
                    : eng.status === 'LOUÉ'
                      ? 'bg-amber-100 text-amber-950'
                      : 'bg-red-100 text-red-900';
                return (
                  <div key={eng.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col text-xs shadow-sm">
                    {eng.photoDataUrl ? (
                      <img src={eng.photoDataUrl} alt={eng.name} className="w-full h-36 object-cover bg-slate-100" />
                    ) : (
                      <div className="w-full h-24 bg-[#071A3E] text-white flex items-center justify-center font-display font-bold">
                        {eng.category} · NAYOPRO BTP
                      </div>
                    )}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#071A3E] text-sm">{eng.name}</span>
                          <span className={`px-2 py-0.5 rounded-md font-extrabold text-[10px] ${badgeCls}`}>{eng.status}</span>
                        </div>
                        <p className="text-slate-500">
                          {eng.category} · {eng.province} / {eng.commune} {eng.operatorIncluded ? tx(lang, '· Opérateur inclus', '· Shofele akotisami', '· Operator included', '· Dereva yupo') : ''}
                        </p>
                        <p className="font-mono-num font-extrabold text-[#071A3E]">
                          {formatSingleCurrency(eng.pricePerDayCdf, 'CDF')} / {tx(lang, 'jour', 'mokolo', 'day', 'siku')} · {formatSingleCurrency(eng.pricePerHourCdf, 'CDF')} / h
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setRentError(null);
                            setRentTargetMach(eng);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                        >
                          {tx(lang, 'LOUER', 'FUTISA', 'RENT', 'KODISHA')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalendarMach(eng)}
                          className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                        >
                          {tx(lang, 'VOIR CALENDRIER', 'TALA CALENDRIER', 'VIEW CALENDAR', 'TAZAMA KALENDA')}
                        </button>
                        <select
                          value={eng.status}
                          onChange={(e) =>
                            void api.adminUpdateMachinery(eng.id, { status: e.target.value as MachineryStatus }).then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                          }
                          className="rounded-xl border border-slate-300 px-2 py-1 text-[11px] font-bold bg-white"
                        >
                          <option value="DISPO">{tx(lang, 'DISPO', 'AZALI', 'AVAILABLE', 'INAPATIKANA')}</option>
                          <option value="LOUÉ">{tx(lang, 'LOUÉ', 'EFUTAMI', 'RENTED', 'IMEKODISHWA')}</option>
                          <option value="EN MAINTENANCE">{tx(lang, 'EN MAINTENANCE', 'BONGISAMI', 'MAINTENANCE', 'MATENGENEZO')}</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            void api.adminDeleteMachinery(eng.id).then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* DEMANDES DE RÉSERVATION ENGINS EN ATTENTE (CLIENTS) */}
            {(() => {
              const pendingMachineryRequests = (data.waitingDemands || []).filter((d) =>
                d.service.startsWith('Location Engin :')
              );
              if (pendingMachineryRequests.length === 0) return null;
              return (
                <div className="bg-white rounded-2xl border-2 border-[#00C2A8]/50 p-5 space-y-3 text-xs">
                  <h3 className="font-display font-bold text-sm text-[#071A3E]">
                    Demandes de Réservation Clients en Attente ({pendingMachineryRequests.length})
                  </h3>
                  <div className="space-y-2">
                    {pendingMachineryRequests.map((dem) => (
                      <div key={dem.id} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#071A3E]">
                            {dem.service} ({dem.status})
                          </p>
                          <p className="text-slate-600">{dem.query}</p>
                          <p className="text-slate-500">
                            {dem.userName} · {dem.userPhone} · {dem.province} / {dem.commune} · {formatDateTimeFr(dem.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <a
                            href={buildWhatsAppLink(
                              `Bonjour ${dem.userName}, concernant votre demande ${dem.service} (${dem.commune}), notre équipe NAYOPRO vous confirme la suite.`,
                              dem.userPhone
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                          >
                            WHATSAPP
                          </a>
                          {dem.status === 'En attente' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateDemandStatus(dem.id, 'Prise en charge').then(() => loadOverview())}
                              className="px-2.5 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                            >
                              Prise en charge
                            </button>
                          )}
                          {dem.status !== 'Résolue' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateDemandStatus(dem.id, 'Résolue').then(() => loadOverview())}
                              className="px-2.5 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-bold"
                            >
                              Résolue
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            {/* LISTE DES LOCATIONS */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Locations & Réservations Engins', 'Locations & Réservations ya Ba Engins', 'Equipment Rentals & Bookings', 'Ukodishaji & Uhifadhi wa Mitambo')} ({rentals.length})
              </h3>
              {rentals.length === 0 ? (
                <p className="text-slate-500">{tx(lang, "Aucune location enregistrée pour l'instant.", 'Location moko te sikoyo.', 'No rentals recorded yet.', 'Hakuna ukodishaji bado.')}</p>
              ) : (
                <div className="space-y-2">
                  {rentals.map((r) => (
                    <div key={r.id} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#071A3E]">
                          <span className="font-mono-num">{r.rentalNumber}</span> · {r.machineryName} ({r.status})
                        </p>
                        <p className="text-slate-600">
                          {tx(lang, 'Du', 'Uta', 'From', 'Kuanzia')} <strong className="font-mono-num">{r.startDate}</strong> {tx(lang, 'au', 'tii', 'to', 'hadi')} <strong className="font-mono-num">{r.endDate}</strong> ({r.totalDays} j) ·{' '}
                          {r.clientName} ({r.clientPhone}) · <strong className="font-mono-num">{formatSingleCurrency(r.totalCdf, 'CDF')}</strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <a
                          href={buildWhatsAppLink(
                            `Bonjour ${r.clientName}, rappel location engin ${r.machineryName} (${r.rentalNumber}) du ${r.startDate} au ${r.endDate}.`,
                            r.clientPhone
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                        >
                          WHATSAPP
                        </a>
                        {r.status === 'EN COURS' && (
                          <button
                            type="button"
                            onClick={() => void handleReturnRental(r.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'RENDRE (REMETTRE DISPO)', 'ZONGISA (EZALA DISPO)', 'RETURN (SET AVAILABLE)', 'REJESHA')}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 8 : GESTION PANNEAU PUBLICITAIRE (1 SEUL FORMULAIRE PROPRE) */}
      {/* ================================================================ */}
      {menu === 'ads' && (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
            <div>
              <h2 className="font-display font-bold text-lg text-[#071A3E] flex items-center gap-2">
                <Megaphone className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, '8. Gestion Panneau Publicitaire', '8. Boyangeli Panneau Publicitaire', '8. Billboard Management', '8. Usimamizi wa Mabango')}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {mergedAdminAds.length} pub(s) dans publicites (synchronisées avec Accueil &amp; TV Veille).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setAdsSubTab('list')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors ${
                  adsSubTab === 'list'
                    ? 'bg-[#071A3E] text-[#FFC107]'
                    : 'bg-slate-100 text-[#071A3E] hover:bg-slate-200'
                }`}
              >
                <Megaphone className="w-4 h-4" />
                <span>Campagnes ({mergedAdminAds.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setAdsSubTab('impact')}
                className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors ${
                  adsSubTab === 'impact'
                    ? 'bg-[#071A3E] text-[#00C2A8]'
                    : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>IMPACT DES PUBS</span>
              </button>
              <button
                type="button"
                onClick={() => void handleRefreshAdsList()}
                disabled={refreshingAds}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs sm:text-sm font-black shadow-sm transition-transform active:scale-95"
              >
                <RefreshCw className={`w-4 h-4 text-[#FFC107] ${refreshingAds ? 'animate-spin' : ''}`} />
                <span>Actualiser</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCheckAdminStatus()}
                disabled={checkingAdminStatus}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-[#071A3E] border border-amber-300 text-xs sm:text-sm font-black shadow-xs transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-[#071A3E]" />
                <span>{checkingAdminStatus ? 'Vérification...' : 'Vérifier mon statut Admin'}</span>
              </button>
              {adsSubTab === 'list' && (
                <button
                  type="button"
                  onClick={() => setShowCreateAdForm((prev) => !prev)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] text-xs sm:text-sm font-black whitespace-nowrap shadow-xs"
                >
                  <Plus className="w-4 h-4" />
                  <span>{showCreateAdForm ? 'Masquer Formulaire' : 'Nouvelle Pub'}</span>
                </button>
              )}
            </div>
          </div>

          {adminStatusReport && (
            <div className="p-4 rounded-2xl bg-slate-50 border-2 border-[#071A3E]/20 text-xs sm:text-sm space-y-2.5 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-black text-[#071A3E]">
                  <ShieldCheck className={`w-4 h-4 ${adminStatusReport.isFounder && adminStatusReport.tokenFresh ? 'text-emerald-600' : 'text-red-600'}`} />
                  <span>Statut Admin Firebase</span>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminStatusReport(null)}
                  aria-label="Fermer"
                  className="text-slate-500 hover:text-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="font-bold text-slate-500">Email connecté</div>
                  <div className="font-black text-[#071A3E] break-all">
                    {adminStatusReport.email || 'Non connecté à Google'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="font-bold text-slate-500">UID Firebase</div>
                  <div className="font-mono font-black text-[#071A3E] break-all">
                    {adminStatusReport.uid || '—'}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <div className="font-bold text-slate-500">Rôle</div>
                  <div className="font-black text-[#071A3E]">
                    {adminStatusReport.roleLabel}
                    {adminStatusReport.roles.length > 0 && (
                      <span className="block text-[11px] font-semibold text-emerald-700">
                        ({adminStatusReport.roles.join(', ')})
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                <span>
                  Token actuel :{' '}
                  <strong className={adminStatusReport.tokenFresh ? 'text-emerald-700' : 'text-red-700'}>
                    {adminStatusReport.tokenFresh ? 'Valide & rafraîchi' : 'Absent / expiré'}
                  </strong>
                  {' · '}Firestore <code>admins/{'{uid}'}</code> :{' '}
                  <strong className={adminStatusReport.firestoreAdminDocExists ? 'text-emerald-700' : 'text-amber-700'}>
                    {adminStatusReport.firestoreAdminDocExists ? 'Créé' : 'Non détecté'}
                  </strong>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleCheckAdminStatus()}
                    disabled={checkingAdminStatus}
                    className="px-3 py-1.5 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-[#071A3E] font-black"
                  >
                    {checkingAdminStatus ? 'Actualisation...' : 'Actualiser'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResetAdminCacheAndReconnect()}
                    disabled={resettingAdminCache}
                    className="px-3 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] font-black"
                  >
                    {resettingAdminCache ? 'Reconnexion...' : 'Vider le cache & Reconnecter Admin'}
                  </button>
                </div>
              </div>
              {adminStatusReport.firestoreCheckError && (
                <p className="text-xs font-bold text-red-700">{adminStatusReport.firestoreCheckError}</p>
              )}
            </div>
          )}

          {adsSubTab === 'impact' ? (
            <AdminImpactDashboardPanel />
          ) : (
            <>
          {/* UN SEUL MESSAGE À LA FOIS POUR TOUTE ACTION DU PANNEAU PUBLICITAIRE */}
          {(adFormError || adVideoError || adAudioError) ? (
            <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-500 text-xs sm:text-sm font-black text-red-700 flex flex-wrap items-center justify-between gap-3">
              <span>{adFormError || adVideoError || adAudioError}</span>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleResetAdminCacheAndReconnect()}
                  disabled={resettingAdminCache}
                  className="px-3 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-black whitespace-nowrap"
                >
                  {resettingAdminCache ? 'Reconnexion...' : 'Vider le cache & Reconnecter Admin'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAdFormError(null);
                    setAdVideoError(null);
                    setAdAudioError(null);
                  }}
                  aria-label="Fermer"
                  className="text-red-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : adFormSuccess ? (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-500 text-xs sm:text-sm font-black text-emerald-800 flex items-center justify-between gap-3">
              <span>{adFormSuccess}</span>
              <button type="button" onClick={() => setAdFormSuccess(null)} aria-label="Fermer" className="text-emerald-800">
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : null}

          {/* 1 SEUL FORMULAIRE COMPLET : Titre, Description, Téléphone, Lien, Prix, Photos (max 5), Vidéo, Son/Voix, Durée, Publier */}
          {showCreateAdForm && (
            <form onSubmit={handleCreateAdSubmit} className="bg-white rounded-2xl border-2 border-slate-200 p-5 space-y-4 shadow-sm">

              {/* 1. CHAMPS PRINCIPAUX */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="sm:col-span-2">
                  <label className="block font-black text-[#071A3E] mb-1">
                    Titre de la pub <span className="text-red-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={adTitle}
                    onChange={(e) => {
                      setAdTitle(e.target.value);
                      if (adFormError) setAdFormError(null);
                    }}
                    placeholder="Ex : Promo Spéciale, Shopping Ladies..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm font-semibold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    value={adDesc}
                    onChange={(e) => setAdDesc(e.target.value)}
                    placeholder="Courte description affichée sur la pub..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Téléphone</label>
                  <input
                    type="text"
                    value={adWhatsapp}
                    onChange={(e) => setAdWhatsapp(e.target.value)}
                    placeholder="Ex : +243 853 596 856"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Lien du client (optionnel)
                  </label>
                  <div className="relative flex items-center">
                    <Link2 className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
                    <input
                      type="text"
                      value={adLien}
                      onChange={(e) => setAdLien(e.target.value)}
                      placeholder="Ex : https://monsite.com ou https://wa.me/243..."
                      className="w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 py-2.5 text-xs sm:text-sm"
                    />
                  </div>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nom / Entreprise (optionnel)</label>
                  <input
                    type="text"
                    value={adNomSociete}
                    onChange={(e) => setAdNomSociete(e.target.value)}
                    placeholder="Ex : Vodacom, Marché des Ladies..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Prix (optionnel)</label>
                  <input
                    type="text"
                    value={adPriceLabel}
                    onChange={(e) => setAdPriceLabel(e.target.value)}
                    placeholder="Ex : 25 000 CDF"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-xs sm:text-sm"
                  />
                </div>
              </div>

              {/* 2. PHOTOS MULTIPLES (MAX 5, 50 MO) & 3. VIDÉO (1 MAX, 500 MO, 5 MIN) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black text-[#071A3E]">
                    <span>Photos ({selectedPhotos.length}/{MAX_BILLBOARD_PHOTOS})</span>
                    <span className="text-[11px] font-semibold text-slate-500">Max 50 Mo / photo</span>
                  </div>
                  <label className={`inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs sm:text-sm font-black cursor-pointer ${selectedPhotos.length >= MAX_BILLBOARD_PHOTOS ? 'opacity-50 pointer-events-none' : ''}`}>
                    <Camera className="w-4 h-4 text-[#FFC107]" />
                    <span>[ Choisir des photos (max 5) ]</span>
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      multiple
                      disabled={creatingAd || selectedPhotos.length >= MAX_BILLBOARD_PHOTOS}
                      className="hidden"
                      onChange={(e) => {
                        void handleSelectMultiplePhotos(e.target.files);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {selectedPhotos.length > 0 && (
                    <div className="flex flex-wrap gap-2.5 pt-1">
                      {selectedPhotos.map((p, idx) => (
                        <div key={p.id} className="relative w-[100px] h-[100px] shrink-0">
                          {p.previewUrl ? (
                            <img
                              src={p.previewUrl}
                              alt={`Photo ${idx + 1}`}
                              className="w-[100px] h-[100px] object-cover rounded-xl border-2 border-[#00C2A8]"
                            />
                          ) : (
                            <div className="w-[100px] h-[100px] rounded-xl border-2 border-[#00C2A8] bg-white flex items-center justify-center text-[10px] font-bold text-[#071A3E] p-1 text-center">
                              {p.file.name}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => removeSingleSelectedPhoto(p.id)}
                            disabled={creatingAd}
                            aria-label={`Retirer photo ${idx + 1}`}
                            className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-600 text-white font-black text-xs flex items-center justify-center shadow cursor-pointer"
                          >
                            X
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-black text-[#071A3E]">
                    <span>Vidéo (1 max)</span>
                    <span className="text-[11px] font-semibold text-slate-500">500 Mo max · 5 min max</span>
                  </div>
                  <label className="inline-flex items-center justify-center gap-2 w-full px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-black cursor-pointer">
                    <Video className="w-4 h-4 text-[#FFC107]" />
                    <span>[ Choisir une vidéo ]</span>
                    <input
                      type="file"
                      accept="video/*"
                      disabled={creatingAd}
                      className="hidden"
                      onChange={(e) => {
                        void handleSelectSingleVideo(e.target.files?.[0] || null);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {selectedVideoFile && (
                    <div className="p-2.5 rounded-xl bg-white border border-blue-200 flex items-center justify-between gap-2 text-xs font-bold text-[#071A3E]">
                      <span className="truncate">
                        🎥 {selectedVideoFile.name} - {(selectedVideoFile.size / (1024 * 1024)).toFixed(1)} Mo
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedVideoFile(null)}
                        disabled={creatingAd}
                        className="p-1 rounded-lg bg-red-100 text-red-700 shrink-0"
                        aria-label="Retirer la vidéo"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 4. SECTION SON / MUSIQUE / CHANSON / VOIX DU BOSS */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-black text-[#071A3E] flex items-center gap-1.5">
                    <Volume2 className="w-4 h-4 text-[#00C2A8]" />
                    <span>SON (optionnel : Voix, Musique MP3 ou Son prêt)</span>
                  </p>
                  {adSoundChoice !== 'vide' && (
                    <button
                      type="button"
                      onClick={() => {
                        setAdSoundChoice('vide');
                        setSelectedAudioFile(null);
                        setSelectedAudioDurationSec(0);
                        setSelectedPresetSound('Aucun');
                        setAdAudioError(null);
                        resetVoiceRecordingState();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-[11px]"
                    >
                      Aucun son
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    type="button"
                    disabled={creatingAd}
                    onClick={() => {
                      setAdSoundChoice('voix_boss');
                      setAdAudioError(null);
                      setVoiceMicError(null);
                    }}
                    className={`px-3 py-2.5 rounded-xl font-black flex items-center justify-center gap-1.5 border-2 transition-colors ${
                      adSoundChoice === 'voix_boss'
                        ? 'bg-[#071A3E] text-white border-[#071A3E]'
                        : 'bg-white text-[#071A3E] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Mic className="w-4 h-4 text-[#FFC107]" />
                    <span>[ 🎤 Enregistrer ma voix ]</span>
                  </button>

                  <label
                    className={`px-3 py-2.5 rounded-xl font-black flex items-center justify-center gap-1.5 border-2 cursor-pointer transition-colors ${
                      adSoundChoice === 'musique'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white text-[#071A3E] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Volume2 className="w-4 h-4 text-[#00C2A8]" />
                    <span>[ Choisir MP3 - 10 Mo / 60s ]</span>
                    <input
                      type="file"
                      accept={AUDIO_ONLY_INPUT_ACCEPT}
                      disabled={creatingAd}
                      className="hidden"
                      onChange={(e) => {
                        void handleSelectAudioMp3(e.target.files?.[0] || null, 'create');
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    disabled={creatingAd}
                    onClick={() => {
                      setAdSoundChoice('son_pret');
                      setAdAudioError(null);
                    }}
                    className={`px-3 py-2.5 rounded-xl font-black flex items-center justify-center gap-1.5 border-2 transition-colors ${
                      adSoundChoice === 'son_pret'
                        ? 'bg-amber-500 text-[#071A3E] border-amber-600'
                        : 'bg-white text-[#071A3E] border-slate-300 hover:bg-slate-100'
                    }`}
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>[ Son prêt : Promo / Urgent / Fête ]</span>
                  </button>
                </div>

                {voiceMicError && (
                  <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-400 font-bold text-amber-900">
                    {voiceMicError}
                  </div>
                )}

                {adSoundChoice === 'voix_boss' && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2.5">
                    {!isRecordingVoice && !recordedVoiceFile && (
                      <button
                        type="button"
                        disabled={creatingAd}
                        onClick={() => void startVoiceRecording('create')}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-black"
                      >
                        <Mic className="w-4 h-4" />
                        <span>[ 🎤 Enregistrer ] (max 60 sec)</span>
                      </button>
                    )}

                    {isRecordingVoice && voiceRecorderTarget === 'create' && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-2 font-black text-red-700">
                          <span className="w-3 h-3 rounded-full bg-red-600 animate-ping" />
                          <span>
                            Enregistrement en cours... 00:{String(voiceRecordingSeconds).padStart(2, '0')} / 01:00
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={stopVoiceRecording}
                          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#071A3E] text-white font-black"
                        >
                          <Square className="w-3.5 h-3.5 fill-current" />
                          <span>[ Stop ]</span>
                        </button>
                      </div>
                    )}

                    {!isRecordingVoice && recordedVoiceFile && voiceRecorderTarget === 'create' && (
                      <div className="space-y-2">
                        {recordedVoiceKept ? (
                          <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-emerald-50 border border-emerald-400 font-black text-emerald-900">
                            <span>✅ Voix gardée : {recordedVoiceDurationSec} sec</span>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={togglePlayRecordedVoice}
                                className="px-3 py-1 rounded-lg bg-[#071A3E] text-white font-bold text-[11px]"
                              >
                                {isPlayingVoicePreview ? '[ ⏸ Stop ]' : '[ ▶ Écouter ]'}
                              </button>
                              <button
                                type="button"
                                onClick={resetVoiceRecordingState}
                                className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 font-bold text-[11px]"
                              >
                                X
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#071A3E]">
                              Durée enregistrée : {recordedVoiceDurationSec} sec
                            </span>
                            <button
                              type="button"
                              onClick={togglePlayRecordedVoice}
                              className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 text-[#071A3E] font-black"
                            >
                              {isPlayingVoicePreview ? '[ ⏸ Stop ]' : '[ ▶ Écouter ]'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void startVoiceRecording('create')}
                              className="px-3 py-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 text-amber-900 font-black"
                            >
                              [ 🔄 Recommencer ]
                            </button>
                            <button
                              type="button"
                              onClick={() => setRecordedVoiceKept(true)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black"
                            >
                              [ ✅ Garder ma voix ]
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {adSoundChoice === 'musique' && selectedAudioFile && (
                  <div className="p-2.5 rounded-xl bg-white border border-emerald-300 flex items-center justify-between gap-2 font-bold text-emerald-900">
                    <span className="truncate">
                      🔊 Musique gardée : {selectedAudioFile.name} - {(selectedAudioFile.size / (1024 * 1024)).toFixed(2)} Mo - {selectedAudioDurationSec} sec
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedAudioFile(null);
                        setSelectedAudioDurationSec(0);
                        setAdSoundChoice('vide');
                      }}
                      className="p-1 rounded-lg bg-red-100 text-red-700 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {adSoundChoice === 'son_pret' && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#071A3E]">Choisir un son prêt :</span>
                    {(['Promo', 'Urgent', 'Fête', 'Aucun'] as const).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setSelectedPresetSound(preset);
                          if (preset !== 'Aucun') playPresetSample(preset);
                        }}
                        className={`px-3 py-1.5 rounded-xl font-black border ${
                          selectedPresetSound === preset
                            ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                            : 'bg-slate-100 text-slate-700 border-slate-300'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* 4B. ZONE SECRÈTE DE DIFFUSION (ADMIN UNIQUEMENT — INVISIBLE AU PUBLIC) */}
              <div className="p-4 rounded-xl bg-[#071A3E]/5 border border-[#071A3E]/20 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-black text-[#071A3E]">
                    Zone Secrète de Diffusion (Admin uniquement — jamais affichée au public)
                  </p>
                  <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                    CONFIDENTIEL
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Catégorie de diffusion</label>
                    <select
                      value={adZoneSecrete}
                      onChange={(e) => setAdZoneSecrete(e.target.value as AdZoneCategory)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-[#071A3E]"
                    >
                      <option value="INTERNATIONAL">INTERNATIONAL (Partout)</option>
                      <option value="PAYS">PAR PAYS</option>
                      <option value="PROVINCE">PAR PROVINCE</option>
                    </select>
                  </div>
                  {adZoneSecrete === 'PROVINCE' && (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Province cible</label>
                      <select
                        value={adProvinceSecrete}
                        onChange={(e) => setAdProvinceSecrete(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                      >
                        {BILLBOARD_PROVINCE_OPTIONS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  {adZoneSecrete === 'PAYS' && (
                    <div>
                      <label className="block font-bold text-slate-700 mb-1">Pays cible</label>
                      <select
                        value={adPaysSecret}
                        onChange={(e) => setAdPaysSecret(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                      >
                        {BILLBOARD_COUNTRY_OPTIONS.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                  )}
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">Ville cible (optionnel)</label>
                    <select
                      value={adVilleSecrete}
                      onChange={(e) => setAdVilleSecrete(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold"
                    >
                      <option value="">Toutes les villes de la zone</option>
                      {BILLBOARD_TOP_CITY_OPTIONS.map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              {/* 5. SECTION DURÉE / EXPIRATION */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <label className="inline-flex items-center gap-2.5 font-black text-[#071A3E] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={adHasExpiration}
                    onChange={(e) => setAdHasExpiration(e.target.checked)}
                    className="w-4 h-4 accent-[#071A3E]"
                  />
                  <span>Activer une durée pour cette publication</span>
                </label>

                {adHasExpiration ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="flex items-center gap-2">
                      <label className="font-bold text-slate-700">Nombre :</label>
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={adDurationNumber}
                        onChange={(e) => setAdDurationNumber(e.target.value)}
                        className="w-20 rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-center"
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="font-bold text-slate-700">Unité :</label>
                      <select
                        value={adDurationUnit}
                        onChange={(e) => setAdDurationUnit(e.target.value as AdDurationUnit)}
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                      >
                        <option value="Heures">Heures</option>
                        <option value="Jours">Jours</option>
                        <option value="Semaines">Semaines</option>
                        <option value="Mois">Mois</option>
                        <option value="Année">Année</option>
                      </select>
                    </div>
                    <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 font-black">
                      Expire le : {formatExpirationDateFr(computeAdExpirationIso(new Date(), Number(adDurationNumber) || 1, adDurationUnit))}
                    </span>
                  </div>
                ) : (
                  <p className="text-slate-500 font-semibold">
                    Permanent : la publication et sa vidéo restent pour toujours dans Firestore jusqu&apos;à suppression manuelle par l&apos;administrateur.
                  </p>
                )}
              </div>

              {(adUploading || adUploadProgress !== null) && (
                <div className="p-3 rounded-xl bg-sky-50 border-2 border-sky-400 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#071A3E]">
                    <span>{adUploadLabel || `Envoi en cours : ${adUploadProgress ?? 0}%`}</span>
                    <span className="font-mono-num text-sm">{adUploadProgress ?? 0}%</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className="h-full bg-[#00C2A8] transition-all duration-150"
                      style={{ width: `${Math.max(4, adUploadProgress ?? 0)}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={creatingAd}
                  className="px-6 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black whitespace-nowrap shadow-md disabled:opacity-50 cursor-pointer"
                >
                  {creatingAd ? 'Envoi en cours...' : '[ PUBLIER LA PUB ]'}
                </button>
              </div>
            </form>
          )}

          {editingAd && (() => {
            const totalEditPhotos = editingAd.keptImageUrls.length + editingAd.newPhotoItems.length;
            return (
              <form onSubmit={handleSaveEditAd} className="bg-amber-50 border-2 border-[#071A3E] rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-extrabold text-[#071A3E]">
                    {tx(lang, 'Modifier la Publicité', 'Bongola Pub', 'Edit Ad', 'Hariri Tangazo')} : {editingAd.title}
                  </p>
                  <button type="button" onClick={closeEditingAd} aria-label="Fermer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    required
                    value={editingAd.title}
                    onChange={(e) => setEditingAd({ ...editingAd, title: e.target.value })}
                    placeholder={tx(lang, 'Titre', 'Motó ya likambo', 'Title', 'Kichwa')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.priceLabel}
                    onChange={(e) => setEditingAd({ ...editingAd, priceLabel: e.target.value })}
                    placeholder={tx(lang, 'Prix / Offre', 'Ntalo / Offre', 'Price / Offer', 'Bei / Ofa')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.whatsappLink}
                    onChange={(e) => setEditingAd({ ...editingAd, whatsappLink: e.target.value })}
                    placeholder={tx(lang, 'Numéro / Lien WhatsApp', 'Nimero WhatsApp', 'WhatsApp Link', 'Kiungo WhatsApp')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.description}
                    onChange={(e) => setEditingAd({ ...editingAd, description: e.target.value })}
                    placeholder={tx(lang, 'Description', 'Ndimbola', 'Description', 'Maelezo')}
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingAd.lien}
                    onChange={(e) => setEditingAd({ ...editingAd, lien: e.target.value })}
                    placeholder="Lien du client (https://...)"
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <select
                    value={editingAd.status}
                    onChange={(e) => setEditingAd({ ...editingAd, status: e.target.value as BillboardAd['status'] })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold text-[#071A3E]"
                  >
                    <option value="ACTIVE">Statut : ACTIVE</option>
                    <option value="EN PAUSE">Statut : EN PAUSE / DÉSACTIVÉE</option>
                    <option value="SUSPENDUE">Statut : SUSPENDUE / BLOQUÉE</option>
                    <option value="TERMINÉE">Statut : TERMINÉE</option>
                    <option value="REFUSÉE">Statut : REFUSÉE</option>
                  </select>
                </div>

                {/* MÉDIAS LÉGERS POUR MODIFICATION : miniatures 100px max + texte vidéo sans <video> */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#071A3E]">
                        Photos ({totalEditPhotos}/{MAX_BILLBOARD_PHOTOS})
                      </span>
                      <label className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer ${totalEditPhotos >= MAX_BILLBOARD_PHOTOS ? 'opacity-50 pointer-events-none' : ''}`}>
                        <Camera className="w-3.5 h-3.5 text-[#FFC107]" />
                        <span>Ajouter photo(s)</span>
                        <input
                          type="file"
                          accept={PHOTO_ONLY_INPUT_ACCEPT}
                          multiple
                          disabled={savingEditAd || totalEditPhotos >= MAX_BILLBOARD_PHOTOS}
                          className="hidden"
                          onChange={(e) => {
                            void handleEditAddPhotos(e.target.files);
                            e.target.value = '';
                          }}
                        />
                      </label>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {editingAd.keptImageUrls.map((url, idx) => (
                        <div key={`${url}-${idx}`} className="relative w-[100px] h-[100px] shrink-0">
                          {isHttpsStorageUrl(url) || url.length <= 120_000 ? (
                            <img
                              src={url}
                              alt={`Photo ${idx + 1}`}
                              className="w-[100px] h-[100px] object-cover rounded-xl border border-slate-300"
                            />
                          ) : (
                            <div className="w-[100px] h-[100px] rounded-xl bg-slate-100 border border-slate-300 flex items-center justify-center text-[10px] font-bold p-1 text-center">
                              Image actuelle gardée
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setEditingAd((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      keptImageUrls: prev.keptImageUrls.filter((_, i) => i !== idx),
                                    }
                                  : prev
                              )
                            }
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center"
                          >
                            X
                          </button>
                        </div>
                      ))}
                      {editingAd.newPhotoItems.map((p, idx) => (
                        <div key={p.id} className="relative w-[100px] h-[100px] shrink-0">
                          {p.previewUrl ? (
                            <img
                              src={p.previewUrl}
                              alt={`Nouvelle ${idx + 1}`}
                              className="w-[100px] h-[100px] object-cover rounded-xl border-2 border-[#00C2A8]"
                            />
                          ) : (
                            <div className="w-[100px] h-[100px] rounded-xl bg-slate-100 border-2 border-[#00C2A8] flex items-center justify-center text-[10px] font-bold p-1 text-center">
                              {p.file.name}
                            </div>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                URL.revokeObjectURL(p.previewUrl);
                              } catch {}
                              setEditingAd((prev) =>
                                prev
                                  ? {
                                      ...prev,
                                      newPhotoItems: prev.newPhotoItems.filter((item) => item.id !== p.id),
                                    }
                                  : prev
                              );
                            }}
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-600 text-white font-black text-[10px] flex items-center justify-center"
                          >
                            X
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div className="font-bold text-[#071A3E] truncate">
                      {editingAd.newVideoFile
                        ? `🎥 ${editingAd.newVideoFile.name} (${(editingAd.newVideoFile.size / (1024 * 1024)).toFixed(1)} Mo)`
                        : !editingAd.removeVideo && editingAd.existingVideoName
                          ? `🎥 ${editingAd.existingVideoName}`
                          : 'Aucune vidéo'}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                        <Video className="w-3.5 h-3.5 text-[#FFC107]" />
                        <span>Choisir une vidéo (500 Mo max · 5 min)</span>
                        <input
                          type="file"
                          accept="video/*"
                          disabled={savingEditAd}
                          className="hidden"
                          onChange={(e) => {
                            void handleEditSelectVideo(e.target.files?.[0] || null);
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {(editingAd.newVideoFile || (!editingAd.removeVideo && editingAd.existingVideoUrl)) && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingAd((prev) =>
                              prev ? { ...prev, newVideoFile: null, removeVideo: true } : prev
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 font-bold"
                        >
                          Retirer vidéo
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* SON DANS MODIFICATION */}
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold text-[#071A3E]">
                      🔊 Son :{' '}
                      {editingAd.editSoundChoice === 'keep' && editingAd.existingAudioUrl
                        ? `Son actuel gardé (${editingAd.existingSonType || 'audio'})`
                        : editingAd.editSoundChoice === 'vide'
                          ? 'Aucun son'
                          : editingAd.editSoundChoice === 'voix_boss'
                            ? 'Nouvelle voix'
                            : editingAd.editSoundChoice === 'musique' && editingAd.editAudioFile
                              ? `Musique : ${editingAd.editAudioFile.name}`
                              : editingAd.editSoundChoice === 'son_pret'
                                ? `Son prêt : ${editingAd.editPresetSound}`
                                : 'Aucun'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAd({ ...editingAd, editSoundChoice: 'voix_boss' });
                          void startVoiceRecording('edit');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-white font-bold"
                      >
                        🎤 Enregistrer voix
                      </button>
                      <label className="px-2.5 py-1 rounded-lg bg-emerald-700 text-white font-bold cursor-pointer">
                        MP3 (10 Mo)
                        <input
                          type="file"
                          accept={AUDIO_ONLY_INPUT_ACCEPT}
                          className="hidden"
                          onChange={(e) => {
                            void handleSelectAudioMp3(e.target.files?.[0] || null, 'edit');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <select
                        value={editingAd.editSoundChoice === 'son_pret' ? editingAd.editPresetSound : ''}
                        onChange={(e) => {
                          const v = e.target.value as AdPresetSoundName | '';
                          if (!v) return;
                          setEditingAd({ ...editingAd, editSoundChoice: 'son_pret', editPresetSound: v });
                          if (v !== 'Aucun') playPresetSample(v);
                        }}
                        className="rounded-lg border border-slate-300 px-2 py-1 font-bold"
                      >
                        <option value="">Son prêt...</option>
                        <option value="Promo">Promo</option>
                        <option value="Urgent">Urgent</option>
                        <option value="Fête">Fête</option>
                        <option value="Aucun">Aucun</option>
                      </select>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAd({
                            ...editingAd,
                            editSoundChoice: 'vide',
                            editAudioFile: null,
                            editRecordedVoiceFile: null,
                          })
                        }
                        className="px-2.5 py-1 rounded-lg bg-red-100 text-red-700 font-bold"
                      >
                        Enlever le son
                      </button>
                    </div>
                  </div>
                  {isRecordingVoice && voiceRecorderTarget === 'edit' && (
                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-red-50 border border-red-300">
                      <span className="font-black text-red-700 inline-flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-red-600 animate-ping" />
                        Enregistrement... 00:{String(voiceRecordingSeconds).padStart(2, '0')}
                      </span>
                      <button
                        type="button"
                        onClick={stopVoiceRecording}
                        className="px-3 py-1 rounded-lg bg-[#071A3E] text-white font-black"
                      >
                        Stop
                      </button>
                    </div>
                  )}
                  {!isRecordingVoice && recordedVoiceFile && voiceRecorderTarget === 'edit' && (
                    <div className="flex flex-wrap items-center gap-2 p-2 rounded-lg bg-emerald-50 border border-emerald-300">
                      <span className="font-bold text-emerald-900">Voix : {recordedVoiceDurationSec} sec</span>
                      <button
                        type="button"
                        onClick={togglePlayRecordedVoice}
                        className="px-2.5 py-1 rounded-lg bg-slate-200 font-bold"
                      >
                        {isPlayingVoicePreview ? '⏸ Stop' : '▶ Écouter'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingAd((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  editSoundChoice: 'voix_boss',
                                  editRecordedVoiceFile: recordedVoiceFile,
                                  editRecordedVoiceDurationSec: recordedVoiceDurationSec,
                                }
                              : prev
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                      >
                        ✅ Garder ma voix
                      </button>
                    </div>
                  )}
                </div>

                {/* ZONE SECRÈTE DANS MODIFICATION */}
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <p className="font-black text-[#071A3E]">
                    Zone Secrète de Diffusion (Admin uniquement — invisible au public)
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={editingAd.zone_secrete}
                      onChange={(e) =>
                        setEditingAd({ ...editingAd, zone_secrete: e.target.value as AdZoneCategory })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-black text-[#071A3E]"
                    >
                      <option value="INTERNATIONAL">INTERNATIONAL</option>
                      <option value="PAYS">PAR PAYS</option>
                      <option value="PROVINCE">PAR PROVINCE</option>
                    </select>
                    {editingAd.zone_secrete === 'PROVINCE' && (
                      <select
                        value={editingAd.province_secrete}
                        onChange={(e) =>
                          setEditingAd({ ...editingAd, province_secrete: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                      >
                        {BILLBOARD_PROVINCE_OPTIONS.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                    )}
                    {editingAd.zone_secrete === 'PAYS' && (
                      <select
                        value={editingAd.pays_secret}
                        onChange={(e) =>
                          setEditingAd({ ...editingAd, pays_secret: e.target.value })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
                      >
                        {BILLBOARD_COUNTRY_OPTIONS.map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    )}
                    <select
                      value={editingAd.ville_secrete}
                      onChange={(e) =>
                        setEditingAd({ ...editingAd, ville_secrete: e.target.value })
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
                    >
                      <option value="">Toutes villes de la zone</option>
                      {BILLBOARD_TOP_CITY_OPTIONS.map((v) => (
                        <option key={v} value={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* DURÉE DANS MODIFICATION */}
                <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                  <label className="inline-flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingAd.aExpiration}
                      onChange={(e) => setEditingAd({ ...editingAd, aExpiration: e.target.checked })}
                      className="w-4 h-4 accent-[#071A3E]"
                    />
                    <span>Activer une durée pour cette publication</span>
                  </label>
                  {editingAd.aExpiration && (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={editingAd.dureeNombre}
                        onChange={(e) => setEditingAd({ ...editingAd, dureeNombre: e.target.value })}
                        className="w-20 rounded-lg border border-slate-300 px-2 py-1 font-bold text-center"
                      />
                      <select
                        value={editingAd.dureeUnite}
                        onChange={(e) => setEditingAd({ ...editingAd, dureeUnite: e.target.value as AdDurationUnit })}
                        className="rounded-lg border border-slate-300 px-2 py-1 font-bold"
                      >
                        <option value="Heures">Heures</option>
                        <option value="Jours">Jours</option>
                        <option value="Semaines">Semaines</option>
                        <option value="Mois">Mois</option>
                        <option value="Année">Année</option>
                      </select>
                      <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                        Expire le : {formatExpirationDateFr(computeAdExpirationIso(new Date(), Number(editingAd.dureeNombre) || 1, editingAd.dureeUnite))}
                      </span>
                    </div>
                  )}
                </div>

                {(adUploading || adUploadProgress !== null) && (
                  <div className="p-3 rounded-xl bg-sky-50 border-2 border-sky-400 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-extrabold text-[#071A3E]">
                      <span>{adUploadLabel || `Envoi en cours : ${adUploadProgress ?? 0}%`}</span>
                      <span className="font-mono-num text-sm">{adUploadProgress ?? 0}%</span>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#00C2A8] transition-all duration-150"
                        style={{ width: `${Math.max(4, adUploadProgress ?? 0)}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingEditAd || adUploading}
                    className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold disabled:opacity-50"
                  >
                    {savingEditAd ? 'Enregistrement...' : 'Enregistrer Modifications'}
                  </button>
                  <button
                    type="button"
                    onClick={closeEditingAd}
                    disabled={savingEditAd}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 font-bold"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            );
          })()}

          {/* 7. GESTION ADMIN DE TOUTES LES PUBS */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-extrabold text-sm text-[#071A3E]">
                  Liste des Publicités ({filteredAdminAds.length})
                </h3>
                <div className="flex items-center gap-1">
                  {(
                    [
                      { key: 'ALL', label: `Toutes (${mergedAdminAds.length})` },
                      { key: 'EXTERNE', label: `Externes (${externalAds.length})` },
                      { key: 'COMPTE', label: `Comptes (${accountAds.length})` },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setAdListFilter(f.key)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                        adListFilter === f.key
                          ? 'bg-blue-600 text-white'
                          : 'bg-white border border-slate-200 text-slate-700'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleRefreshAdsList()}
                disabled={refreshingAds}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071A3E] text-white text-xs font-black"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${refreshingAds ? 'animate-spin' : ''}`} />
                <span>[ ACTUALISER LA LISTE ]</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-2.5 px-4">Média &amp; Nom</th>
                    <th className="py-2.5 px-4">Type</th>
                    <th className="py-2.5 px-4">Date &amp; Expiration</th>
                    <th className="py-2.5 px-4">Statut</th>
                    <th className="py-2.5 px-4 text-right">Actions Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredAdminAds.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-500">
                        Aucune publicité pour le moment.
                      </td>
                    </tr>
                  ) : (
                    filteredAdminAds.map((ad) => {
                      const mediaList =
                        Array.isArray(ad.mediaItems) && ad.mediaItems.length > 0
                          ? ad.mediaItems
                          : [
                              ...(ad.photoDataUrl ? [{ id: 'p', type: 'PHOTO' as const, dataUrl: ad.photoDataUrl }] : []),
                              ...(ad.videoDataUrl ? [{ id: 'v', type: 'VIDEO' as const, dataUrl: ad.videoDataUrl }] : []),
                              ...(ad.mediaUrl ? [{ id: 'u', type: (ad.mediaType || 'PHOTO') as 'PHOTO' | 'VIDEO', dataUrl: ad.mediaUrl, mediaUrl: ad.mediaUrl }] : []),
                            ];
                      const firstItem = mediaList[0];
                      const fallbackThumb = DEFAULT_NAYO_AD_IMAGE;
                      const thumbSrc = ad.imageUrls?.[0] || firstItem?.mediaUrl || firstItem?.dataUrl || ad.mediaUrl || fallbackThumb;
                      const isExt = isAdExternal(ad);
                      const displayName = isExt
                        ? ad.nomSociete || ad.providerName
                        : ad.isFounderAd
                          ? 'NAYOPRO (Fondateur)'
                          : ad.nomCompte || ad.providerName;
                      const adExpired = isBillboardAdExpired(ad);
                      const expFormatted = ad.aExpiration && ad.dateExpiration ? formatExpirationDateFr(ad.dateExpiration) : '';
                      return (
                        <React.Fragment key={ad.id}>
                          <tr className="hover:bg-slate-50/70">
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-3">
                                <div className="w-14 h-11 rounded-lg bg-[#071A3E] overflow-hidden shrink-0 flex items-center justify-center border border-slate-200">
                                  {firstItem?.type === 'VIDEO' && !ad.imageUrls?.length ? (
                                    <span className="text-lg">🎥</span>
                                  ) : (
                                    <img
                                      src={thumbSrc}
                                      alt={ad.title}
                                      onError={(e) => {
                                        if (e.currentTarget.src !== fallbackThumb) {
                                          e.currentTarget.src = fallbackThumb;
                                        }
                                      }}
                                      className="w-full h-full object-cover"
                                    />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <p className="font-black text-[#071A3E] truncate max-w-[240px]">
                                    {displayName}
                                    {ad.pinnedTop && (
                                      <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black">
                                        ★ En avant
                                      </span>
                                    )}
                                    {ad.audioUrl && (
                                      <span className="ml-1 px-1.5 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-bold">
                                        🔊
                                      </span>
                                    )}
                                    {(ad.videoUrl || ad.videoDataUrl) && (
                                      <span className="ml-1 px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 text-[10px] font-bold">
                                        🎥
                                      </span>
                                    )}
                                  </p>
                                  <p className="text-[11px] text-slate-600 truncate max-w-[260px]">
                                    {ad.title}
                                    {(ad.numeroWhatsapp || ad.whatsappLink) ? ` · ${ad.numeroWhatsapp || ad.whatsappLink}` : ''}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-[#071A3E] text-[10px] font-black tabular-nums">
                                      👁️ {formatViewsCountFr(getAdExactViews(ad))} vues
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 text-[10px] font-black tabular-nums">
                                      📲 {getAdExactWhatsappClicks(ad)} WhatsApp
                                    </span>
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-100 text-sky-900 text-[10px] font-black tabular-nums">
                                      🔍 {getAdExactVoirClicks(ad)} VOIR
                                    </span>
                                    <span className="inline-flex items-center px-2 py-0.5 rounded bg-[#071A3E]/10 text-[#071A3E] text-[10px] font-bold">
                                      Zone : {ad.zone_secrete || 'INTERNATIONAL'}
                                      {ad.zone_secrete === 'PROVINCE' && ad.province_secrete ? ` (${ad.province_secrete})` : ''}
                                      {ad.zone_secrete === 'PAYS' && ad.pays_secret ? ` (${ad.pays_secret})` : ''}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              {isExt ? (
                                <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900 font-black text-[10px] uppercase">
                                  Externe
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-black text-[10px] uppercase">
                                  Compte
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-[11px] space-y-1">
                              <div className="font-mono-num text-slate-600">
                                {formatDateTimeFr(ad.datePublication || ad.dateCreation || ad.createdAt)}
                              </div>
                              {expFormatted ? (
                                <span
                                  className={`inline-block px-2 py-0.5 rounded font-black text-[10px] ${
                                    adExpired ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'
                                  }`}
                                >
                                  {adExpired ? `Expirée le : ${expFormatted}` : `Expire le : ${expFormatted}`}
                                </span>
                              ) : (
                                <span className="inline-block px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-bold text-[10px]">
                                  Sans expiration
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <span
                                className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                                  adExpired
                                    ? 'bg-red-100 text-red-800'
                                    : ad.status === 'ACTIVE'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : ad.status === 'EN PAUSE'
                                        ? 'bg-amber-100 text-amber-900'
                                        : 'bg-slate-200 text-slate-700'
                                }`}
                              >
                                {adExpired ? 'Expirée' : ad.status === 'ACTIVE' ? 'Actif' : ad.status === 'EN PAUSE' ? 'Désactivée' : ad.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap">
                              <div className="flex flex-wrap justify-end gap-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreviewAdCarouselIdx(0);
                                    setPreviewAdAudioPlaying(false);
                                    stopActiveAdAudio();
                                    setPreviewAdModal(ad);
                                  }}
                                  className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold text-[11px]"
                                >
                                  [ Voir ]
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (extendingAdId === ad.id) {
                                      setExtendingAdId(null);
                                    } else {
                                      setExtendNombreInput(String(ad.dureeNombre && ad.dureeNombre > 0 ? ad.dureeNombre : 7));
                                      setExtendUniteInput(ad.dureeUnite || 'Jours');
                                      setExtendingAdId(ad.id);
                                    }
                                  }}
                                  className="px-2.5 py-1 rounded bg-indigo-100 hover:bg-indigo-200 text-indigo-900 font-bold text-[11px]"
                                >
                                  [ Prolonger ]
                                </button>
                                {ad.status === 'ACTIVE' ? (
                                  <button
                                    type="button"
                                    onClick={() => void handleAdAction(ad.id, 'PAUSER')}
                                    className="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold text-[11px]"
                                  >
                                    [ Désactiver ]
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => void handleAdAction(ad.id, 'ACTIVER')}
                                    className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-extrabold text-[11px]"
                                  >
                                    [ Activer ]
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleAdAction(ad.id, 'TOGGLE_PIN')}
                                  className={`px-2.5 py-1 rounded font-bold text-[11px] ${
                                    ad.pinnedTop
                                      ? 'bg-[#FFC107] text-[#071A3E]'
                                      : 'bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200'
                                  }`}
                                >
                                  {ad.pinnedTop ? '[ ★ En Avant ]' : '[ Mettre en Avant ]'}
                                </button>
                                <button
                                  type="button"
                                  disabled={loadingEditAdId === ad.id}
                                  onClick={() => void handleStartEditAd(ad)}
                                  className="px-2 py-1 rounded border border-slate-300 text-[11px] font-bold disabled:opacity-50"
                                >
                                  {loadingEditAdId === ad.id ? 'Chargement...' : 'Modifier'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteAd(ad)}
                                  className="px-2.5 py-1 rounded bg-red-600 hover:bg-red-700 text-white font-bold text-[11px]"
                                >
                                  [ Supprimer ]
                                </button>
                              </div>
                            </td>
                          </tr>
                          {extendingAdId === ad.id && (
                            <tr className="bg-indigo-50/70">
                              <td colSpan={5} className="px-4 py-2.5">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-black text-[#071A3E]">
                                    Prolonger « {ad.title} » à partir de maintenant :
                                  </span>
                                  <input
                                    type="number"
                                    min={1}
                                    max={999}
                                    value={extendNombreInput}
                                    onChange={(e) => setExtendNombreInput(e.target.value)}
                                    className="w-20 rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold text-center"
                                  />
                                  <select
                                    value={extendUniteInput}
                                    onChange={(e) => setExtendUniteInput(e.target.value as AdDurationUnit)}
                                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 font-bold"
                                  >
                                    <option value="Heures">Heures</option>
                                    <option value="Jours">Jours</option>
                                    <option value="Semaines">Semaines</option>
                                    <option value="Mois">Mois</option>
                                    <option value="Année">Année</option>
                                  </select>
                                  <span className="px-2 py-1 rounded bg-emerald-100 text-emerald-900 font-bold">
                                    Nouvelle fin : {formatExpirationDateFr(computeAdExpirationIso(new Date(), Number(extendNombreInput) || 1, extendUniteInput))}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={extendingAdBusy}
                                    onClick={() => void handleExtendAdDurationSubmit(ad.id)}
                                    className="px-3 py-1 rounded-lg bg-[#071A3E] text-white font-black disabled:opacity-50"
                                  >
                                    {extendingAdBusy ? 'Enregistrement...' : 'Valider prolongation'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setExtendingAdId(null)}
                                    className="px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-slate-700 font-bold"
                                  >
                                    Annuler
                                  </button>
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* MODÉRATION DE TOUS LES COMMENTAIRES DES PUBS */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Modération de Tous les Commentaires Publicités', 'Boyangeli ya Makanisi ya Ba Pubs', 'All Ad Comments Moderation', 'Udhibiti wa Maoni ya Matangazo')} ({allAdComments.length})
            </h3>
            {allAdComments.length === 0 ? (
              <p className="text-xs text-slate-500">{tx(lang, 'Aucun commentaire publicitaire pour le moment.', 'Likanisi moko te ya pub sikoyo.', 'No ad comments yet.', 'Hakuna maoni bado.')}</p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {allAdComments.map(({ ad, comment }) => (
                  <div
                    key={comment.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#071A3E]">
                        {comment.authorName} ({comment.authorMatricule}) {tx(lang, 'sur', 'na', 'on', 'kwenye')} « {ad.title} »
                      </p>
                      <p className="text-slate-700 mt-0.5">{comment.text}</p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          void api
                            .adminModerateAdComment(ad.id, comment.id, comment.pinned ? 'unpin' : 'pin')
                            .then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                        }
                        className="px-2.5 py-1 rounded bg-amber-100 text-amber-950 font-bold"
                      >
                        {comment.pinned ? tx(lang, 'Désépingler', 'Longola libanga', 'Unpin', 'Bandua') : tx(lang, 'Épingler', 'Kanga likolo', 'Pin', 'Bandika')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateAdComment(ad.id, comment.id, 'delete').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateAdComment(ad.id, comment.id, 'delete', true).then(() => {
                            setActionNotice(tx(lang, 'Commentaire supprimé et auteur bloqué.', 'Likanisi elongwami mpe mokomi akangami.', 'Comment deleted and author blocked.', 'Maoni yamefutwa na mwandishi amezuiwa.'));
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1 rounded bg-slate-900 text-white font-bold"
                      >
                        {tx(lang, 'Bloquer auteur', 'Kanga mokomi', 'Block author', 'Zuia mwandishi')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
            </>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 9 : GESTION PARTENAIRES OFFICIELS (TARIFS + JOURS RESTANTS) */}
      {/* ================================================================ */}
      {menu === 'partenaires' && (() => {
        const partners = data.partners || [];
        const alerts = data.partnerExpiryAlerts || [];
        const todayIso = new Date().toISOString().slice(0, 10);
        const getPartnerBadge = (p: PartnerItem) => {
          const isExpired = Boolean(p.contractEndDate && p.contractEndDate < todayIso) || p.status === 'TERMINÉ';
          const stLabel = isExpired ? tx(lang, 'Expiré', 'Esili', 'Expired', 'Imeisha') : !p.active || p.status === 'EN_PAUSE' ? tx(lang, 'Pause', 'Etelemi', 'Paused', 'Imesimama') : tx(lang, 'Actif', 'Azali', 'Active', 'Hai');
          const daysRemaining = p.contractEndDate
            ? Math.ceil((Date.parse(`${p.contractEndDate}T23:59:59Z`) - Date.now()) / 86400000)
            : null;
          if (!isExpired && p.active && p.status !== 'EN_PAUSE') {
            return { stLabel, stRaw: 'ACTIF' as PartnerStatus, daysRemaining, cls: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
          }
          if (!isExpired && (!p.active || p.status === 'EN_PAUSE')) {
            return { stLabel, stRaw: 'EN_PAUSE' as PartnerStatus, daysRemaining, cls: 'bg-amber-100 text-amber-950 border-amber-300' };
          }
          return { stLabel, stRaw: 'TERMINÉ' as PartnerStatus, daysRemaining, cls: 'bg-red-100 text-red-900 border-red-300' };
        };
        return (
          <div className="space-y-5">
            {alerts.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-1.5 text-xs">
                <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700" />
                  {tx(lang, 'Contrats Partenaires arrivant à expiration (≤ 3 jours)', 'Mikolo ya baninga ekómi na suka (≤ mikolo 3)', 'Partner contracts expiring soon (≤ 3 days)', 'Mikataba inayokaribia kuisha (≤ siku 3)')}
                </p>
                {alerts.map((al) => (
                  <p key={al.partnerId} className="font-bold text-[#071A3E]">
                    • {al.message} ({tx(lang, 'Fin', 'Suka', 'End', 'Mwisho')} : {al.contractEndDate})
                  </p>
                ))}
              </div>
            )}

            <form onSubmit={handleCreatePartnerSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <Handshake className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, 'Gestion Partenaires — Ajouter un Partenaire Officiel (Bannière 1000×300px)', 'Boyangeli Baninga — Bakisa Moninga Officiel (Bannière 1000×300px)', 'Partner Management — Add Official Partner (Banner 1000×300px)', 'Usimamizi wa Washirika — Ongeza Mshirika Rasmi')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newPartnerName}
                  onChange={(e) => setNewPartnerName(e.target.value)}
                  placeholder={tx(lang, 'Nom de la marque / partenaire *', 'Kombo ya moninga / marque *', 'Brand / partner name *', 'Jina la mshirika *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={newPartnerSubtitle}
                  onChange={(e) => setNewPartnerSubtitle(e.target.value)}
                  placeholder={tx(lang, 'Sous-titre / Secteur (ex. Ciment & BTP)', 'Mosala / Secteur (ndakisa: Ciment & BTP)', 'Subtitle / Sector (e.g. Cement & BTP)', 'Sekta (mfano: Saruji & Ujenzi)')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={newPartnerWhatsapp}
                  onChange={(e) => setNewPartnerWhatsapp(e.target.value)}
                  placeholder={tx(lang, 'Numéro WhatsApp', 'Nimero WhatsApp', 'WhatsApp Number', 'Namba ya WhatsApp')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="url"
                  value={newPartnerUrl}
                  onChange={(e) => setNewPartnerUrl(e.target.value)}
                  placeholder={tx(lang, 'Site Web / Lien URL (optionnel)', 'Site Web / URL (soki olingi)', 'Website / URL Link (optional)', 'Tovuti / Kiungo (si lazima)')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Formule tarifaire', 'Lolenge ya ntalo', 'Pricing plan', 'Mpango wa bei')}</label>
                  <select
                    value={newPartnerPlan}
                    onChange={(e) => {
                      const plan = e.target.value as PartnerPricingPlan;
                      setNewPartnerPlan(plan);
                      if (plan === 'WEEK_50K') {
                        setNewPartnerPriceCdf(50000);
                        setNewPartnerEnd(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
                      } else if (plan === 'MONTH_150K') {
                        setNewPartnerPriceCdf(150000);
                        setNewPartnerEnd(new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                  >
                    <option value="WEEK_50K">{tx(lang, '50.000 Fc / semaine (7j)', '50.000 Fc / poso (7m)', '50,000 CDF / week (7d)', '50,000 CDF / wiki')}</option>
                    <option value="MONTH_150K">{tx(lang, '150.000 Fc / mois (30j)', '150.000 Fc / sanza (30m)', '150,000 CDF / month (30d)', '150,000 CDF / mwezi')}</option>
                    <option value="CUSTOM">{tx(lang, 'Tarif personnalisé', 'Ntalo mosusu', 'Custom pricing', 'Bei maalum')}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Montant contrat (CDF)', 'Motango ya contrat (CDF)', 'Contract amount (CDF)', 'Kiasi cha mkataba (CDF)')}</label>
                  <input
                    type="number"
                    min={0}
                    value={newPartnerPriceCdf}
                    onChange={(e) => setNewPartnerPriceCdf(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Date début contrat', 'Mokolo ya ebandeli', 'Contract start date', 'Tarehe ya kuanza')}</label>
                  <input
                    type="date"
                    value={newPartnerStart}
                    onChange={(e) => setNewPartnerStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-500 mb-0.5">{tx(lang, 'Date fin contrat', 'Mokolo ya suka', 'Contract end date', 'Tarehe ya mwisho')}</label>
                  <input
                    type="date"
                    value={newPartnerEnd}
                    onChange={(e) => setNewPartnerEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                </div>
                <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50 sm:col-span-2 lg:col-span-4">
                  <Upload className="w-4 h-4 text-[#00C2A8]" />
                  <span>{newPartnerLogo ? tx(lang, 'Logo partenaire importé ✓', 'Logo ekoti ✓', 'Partner logo imported ✓', 'Nembo imepakiwa ✓') : tx(lang, 'Importer Logo Partenaire (PNG/JPG)', 'Kotisa Logo ya Moninga (PNG/JPG)', 'Import Partner Logo (PNG/JPG)', 'Pakia Nembo ya Mshirika')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const compressed = await compressImageFile(f, 512, 0.85);
                      setNewPartnerLogo(compressed);
                    }}
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={savingPartner}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
              >
                {savingPartner ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...') : tx(lang, '+ AJOUTER PARTENAIRE', '+ BAKISA MONINGA', '+ ADD PARTNER', '+ ONGEZA MSHIRIKA')}
              </button>
            </form>

            {editingPartner && (
              <form onSubmit={handleUpdatePartnerSubmit} className="bg-amber-50 rounded-2xl border-2 border-[#071A3E] p-5 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <strong className="text-sm text-[#071A3E]">{tx(lang, 'Modifier Partenaire', 'Bongola Moninga', 'Edit Partner', 'Hariri Mshirika')} : {editingPartner.name}</strong>
                  <button type="button" onClick={() => setEditingPartner(null)}><X className="w-4 h-4" /></button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    required
                    value={editingPartner.name}
                    onChange={(e) => setEditingPartner({ ...editingPartner, name: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingPartner.subtitle || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, subtitle: e.target.value })}
                    placeholder={tx(lang, 'Sous-titre', 'Sous-titre', 'Subtitle', 'Kichwa kidogo')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <input
                    type="text"
                    value={editingPartner.whatsapp || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, whatsapp: e.target.value })}
                    placeholder="WhatsApp"
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                  <input
                    type="url"
                    value={editingPartner.url || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, url: e.target.value })}
                    placeholder={tx(lang, 'Lien URL', 'Lien URL', 'URL Link', 'Kiungo URL')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                  />
                  <select
                    value={editingPartner.partnerPlan || 'MONTH_150K'}
                    onChange={(e) => {
                      const plan = e.target.value as PartnerPricingPlan;
                      setEditingPartner({
                        ...editingPartner,
                        partnerPlan: plan,
                        partnerPriceCdf: plan === 'WEEK_50K' ? 50000 : plan === 'MONTH_150K' ? 150000 : editingPartner.partnerPriceCdf,
                      });
                    }}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                  >
                    <option value="WEEK_50K">{tx(lang, '50.000 Fc / semaine (7j)', '50.000 Fc / poso (7m)', '50,000 CDF / week (7d)', '50,000 CDF / wiki')}</option>
                    <option value="MONTH_150K">{tx(lang, '150.000 Fc / mois (30j)', '150.000 Fc / sanza (30m)', '150,000 CDF / month (30d)', '150,000 CDF / mwezi')}</option>
                    <option value="CUSTOM">{tx(lang, 'Tarif personnalisé', 'Ntalo mosusu', 'Custom pricing', 'Bei maalum')}</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={editingPartner.partnerPriceCdf ?? 150000}
                    onChange={(e) => setEditingPartner({ ...editingPartner, partnerPriceCdf: Number(e.target.value) || 0 })}
                    placeholder={tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                  <input
                    type="date"
                    value={editingPartner.contractStartDate || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, contractStartDate: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                  <input
                    type="date"
                    value={editingPartner.contractEndDate || ''}
                    onChange={(e) => setEditingPartner({ ...editingPartner, contractEndDate: e.target.value })}
                    className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                  />
                </div>
                <button type="submit" disabled={savingPartner} className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-extrabold">
                  {tx(lang, 'Sauvegarder Modifications', 'Bomba Mbongwana', 'Save Changes', 'Hifadhi Mabadiliko')}
                </button>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {partners.map((p) => {
                const { stLabel, stRaw, daysRemaining, cls } = getPartnerBadge(p);
                const planLabel =
                  p.partnerPlan === 'WEEK_50K'
                    ? tx(lang, '50.000 Fc / sem.', '50.000 Fc / poso', '50,000 CDF / wk', '50,000 CDF / wiki')
                    : p.partnerPlan === 'MONTH_150K'
                      ? tx(lang, '150.000 Fc / mois', '150.000 Fc / sanza', '150,000 CDF / mo', '150,000 CDF / mwezi')
                      : p.partnerPriceCdf
                        ? `${p.partnerPriceCdf.toLocaleString('fr-FR')} CDF`
                        : tx(lang, 'Partenaire Officiel', 'Moninga Officiel', 'Official Partner', 'Mshirika Rasmi');
                return (
                  <div key={p.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs shadow-sm">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {p.logoDataUrl ? (
                          <img src={p.logoDataUrl} alt={p.name} className="w-12 h-12 rounded-xl object-contain border border-slate-200 bg-white p-1" />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-[#071A3E] text-[#00C2A8] font-extrabold flex items-center justify-center text-base">
                            {p.name.slice(0, 2).toUpperCase()}
                          </div>
                        )}
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <strong className="text-sm text-[#071A3E]">{p.name}</strong>
                            <span className={`px-2 py-0.5 rounded-md border font-extrabold text-[10px] ${cls}`}>{stLabel}</span>
                            {daysRemaining !== null && (
                              <span
                                className={`px-2 py-0.5 rounded-md font-mono-num font-extrabold text-[10px] ${
                                  daysRemaining <= 0
                                    ? 'bg-red-50 text-red-700'
                                    : daysRemaining <= 3
                                      ? 'bg-amber-100 text-amber-900'
                                      : 'bg-slate-100 text-[#071A3E]'
                                }`}
                              >
                                {tx(lang, 'Jours restants', 'Mikolo etikali', 'Days left', 'Siku zilizobaki')} : {daysRemaining > 0 ? `${daysRemaining}${tx(lang, 'j', 'm', 'd', 's')}` : tx(lang, 'Expiré', 'Esili', 'Expired', 'Imeisha')}
                              </span>
                            )}
                          </div>
                          {p.subtitle && <p className="text-slate-600">{p.subtitle}</p>}
                          <p className="text-[11px] text-slate-500 font-mono-num mt-0.5">
                            {planLabel} · {p.contractStartDate || '-'} → {p.contractEndDate || tx(lang, 'Illimité', 'Suka te', 'Unlimited', 'Bila kikomo')}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setEditingPartner(p)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-[#071A3E]"
                      >
                        {tx(lang, 'MODIFIER', 'BONGOLA', 'EDIT', 'HARIRI')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleTogglePartnerPause(p)}
                        className={`px-2.5 py-1.5 rounded-lg font-extrabold ${
                          stRaw === 'ACTIF' ? 'bg-amber-100 text-amber-950' : 'bg-[#00C2A8] text-[#071A3E]'
                        }`}
                      >
                        {stRaw === 'ACTIF' ? tx(lang, 'PAUSE', 'TELEMISA', 'PAUSE', 'SIMAMISHA') : tx(lang, 'RÉACTIVER', 'FUNGOLA', 'REACTIVATE', 'WASHA TENA')}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReplacePartnerTarget(p);
                          setReplaceName('');
                          setReplaceSubtitle('');
                          setReplaceWhatsapp('');
                          setReplaceUrl('');
                          setReplaceLogo('');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold"
                      >
                        {tx(lang, 'REMPLACER', 'KITISA', 'REPLACE', 'BADILISHA')}
                      </button>
                      {(() => {
                        const safePartnerUrl = sanitizeSafeHttpUrl(p.url);
                        if (!safePartnerUrl) return null;
                        return (
                          <a
                            href={safePartnerUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 text-[#071A3E] font-bold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            {tx(lang, 'SITE', 'SITE', 'WEBSITE', 'TOVUTI')}
                          </a>
                        );
                      })()}
                      <button
                        type="button"
                        onClick={() => void handleDeletePartner(p)}
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'SUPPRIMER', 'LONGOLA', 'DELETE', 'FUTA')}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 10 : DEMANDES PHOTO PROBLÈME (NAYO-DEM-XXX) */}
      {/* ================================================================ */}
      {menu === 'demandes-photo' && (() => {
        const list = (data.problemRequests || []).filter((pr) => {
          if (problemFilter !== 'ALL' && pr.status !== problemFilter) return false;
          return matchesSearch([pr.requestNumber, pr.clientName, pr.userName, pr.whatsapp, pr.commune, pr.departmentLabel, pr.description]);
        });
        return (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                  <Camera className="w-5 h-5 text-[#00C2A8]" />
                  {tx(lang, 'Demandes « Photo du Problème »', 'Basɛngi « Photo ya Likambo »', '"Problem Photo" Requests', 'Maombi ya "Picha ya Tatizo"')} ({list.length})
                </h2>
                <p className="text-xs text-slate-500">{tx(lang, 'Analysez la photo, assignez un expert disponible et créez un devis en 1 clic.', 'Tala photo, pesa na expert oyo azali mpe sala devis na clic 1.', 'Review the photo, assign an available expert and create a quote in 1 click.', 'Kagua picha, mpe mtaalamu na uunde makadirio.')}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(['ALL', 'NOUVEAU', "ENVOYÉ À L'EXPERT", 'RÉSOLU', 'REFUSÉ'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setProblemFilter(st)}
                    className={`px-3 py-1.5 rounded-xl font-extrabold border ${
                      problemFilter === st ? 'bg-[#071A3E] text-white border-[#071A3E]' : 'bg-slate-50 text-[#071A3E] border-slate-200'
                    }`}
                  >
                    {st === 'ALL'
                      ? tx(lang, 'TOUTES', 'NYONSO', 'ALL', 'ZOTE')
                      : st === 'NOUVEAU'
                        ? tx(lang, 'NOUVEAU', 'YA SIKA', 'NEW', 'MPYA')
                        : st === "ENVOYÉ À L'EXPERT"
                          ? tx(lang, "ENVOYÉ À L'EXPERT", 'ETINDAMI NA EXPERT', 'SENT TO EXPERT', 'IMETUMWA KWA MTAALAMU')
                          : st === 'RÉSOLU'
                            ? tx(lang, 'RÉSOLU', 'ESILI', 'RESOLVED', 'IMETATULIWA')
                            : tx(lang, 'REFUSÉ', 'EBOYAMI', 'REFUSED', 'IMEKATALIWA')}
                  </button>
                ))}
              </div>
            </div>

            {list.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                {tx(lang, 'Aucune demande Photo Problème pour ce filtre.', 'Bosɛngi moko te ya Photo ya Likambo.', 'No Problem Photo requests for this filter.', 'Hakuna ombi kwa kichujio hiki.')}
              </div>
            ) : (
              <div className="space-y-3">
                {list.map((pr) => {
                  const selectedExpId = problemAssignSelections[pr.id] || pr.assignedProviderId || data.providers[0]?.id || '';
                  return (
                    <div key={pr.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs shadow-sm">
                      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-3">
                        <div className="space-y-1.5 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num font-extrabold text-sm text-[#071A3E]">{pr.requestNumber}</span>
                            <span className="px-2 py-0.5 rounded bg-[#071A3E] text-white font-bold text-[10px]">{pr.departmentLabel}</span>
                            <span
                              className={`px-2 py-0.5 rounded font-extrabold text-[10px] ${
                                pr.status === 'RÉSOLU'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : pr.status === 'NOUVEAU'
                                    ? 'bg-amber-100 text-amber-950'
                                    : pr.status === 'REFUSÉ'
                                      ? 'bg-red-100 text-red-900'
                                      : 'bg-sky-100 text-sky-900'
                              }`}
                            >
                              {pr.status}
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono-num">{formatDateTimeFr(pr.createdAt)}</span>
                          </div>
                          <p className="text-slate-800 font-semibold">{pr.description}</p>
                          <p className="text-slate-500">
                            {tx(lang, 'Client', 'Client', 'Client', 'Mteja')} : <strong>{pr.clientName || pr.userName || tx(lang, 'Visiteur', 'Mopaya', 'Visitor', 'Mgeni')}</strong> · WhatsApp :{' '}
                            <span className="font-mono-num">{pr.whatsapp}</span> · {pr.province} / {pr.commune}
                            {pr.assignedProviderName ? ` · ${tx(lang, 'Assigné à', 'Epesami na', 'Assigned to', 'Imepewa')} : ${pr.assignedProviderName} (${pr.assignedProviderMatricule})` : ''}
                          </p>
                          {pr.photosDataUrls && pr.photosDataUrls.length > 0 && (
                            <div className="flex flex-wrap gap-2 pt-1">
                              {pr.photosDataUrls.map((src, i) => (
                                <button
                                  key={i}
                                  type="button"
                                  onClick={() => setProblemZoomPhoto(src)}
                                  className="rounded-xl overflow-hidden border border-slate-200 hover:border-[#00C2A8]"
                                >
                                  <img src={src} alt={`Problème ${i + 1}`} className="w-24 h-20 object-cover" />
                                </button>
                              ))}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-col gap-2 lg:w-72 shrink-0 bg-slate-50 rounded-xl p-3 border border-slate-200">
                          <select
                            value={selectedExpId}
                            onChange={(e) =>
                              setProblemAssignSelections((prev) => ({ ...prev, [pr.id]: e.target.value }))
                            }
                            className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-[#071A3E]"
                          >
                            {data.providers.map((exp) => (
                              <option key={exp.id} value={exp.id}>
                                {exp.name} ({exp.profession} · {exp.commune})
                              </option>
                            ))}
                          </select>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'ASSIGN', selectedExpId, false)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold"
                            >
                              {tx(lang, 'ASSIGNER', 'PESA NA EXPERT', 'ASSIGN', 'PANGIA')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'ASSIGN', selectedExpId, true)}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold"
                            >
                              {tx(lang, 'DEVIS AUTO', 'DEVIS AUTO', 'AUTO QUOTE', 'MAKADIRIO')}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'RESOLVE')}
                              className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                            >
                              {tx(lang, 'RÉSOLUE', 'ESILI', 'RESOLVED', 'IMETATULIWA')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleProblemRequestAction(pr, 'REFUSE')}
                              className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-800 font-bold"
                            >
                              {tx(lang, 'REFUSER', 'BOYA', 'REFUSE', 'KATAA')}
                            </button>
                            <a
                              href={buildWhatsAppLink(
                                `Bonjour, votre demande Photo Problème ${pr.requestNumber} (${pr.departmentLabel}) est prise en charge sur NAYOPRO.`,
                                pr.whatsapp
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-950 font-extrabold"
                            >
                              WHATSAPP
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 11 : GÉNÉRATEUR D'AFFICHES HAUTE RÉSOLUTION (5 MODÈLES + 3 FORMATS) */}
      {/* ================================================================ */}
      {menu === 'posters' && (() => {
        const shareSummary = encodeURIComponent(
          `${posterTitle}\n${posterSubtitle}${posterPriceLabel ? `\n${tx(lang, 'Prix', 'Ntalo', 'Price', 'Bei')} : ${posterPriceLabel}` : ''}\nWhatsApp : ${posterWhatsapp}\nSur www.nayopro.pro`
        );
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-xs shadow-sm">
                <div>
                  <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                    <ImageIcon className="w-5 h-5 text-[#00C2A8]" />
                    {tx(lang, "Générateur d'Affiches Marketing Haute Résolution", 'Esaleli ya Ba Affiches Marketing HD', 'HD Marketing Poster Generator', 'Kiunda Mabango ya HD')}
                  </h2>
                  <p className="text-slate-500 mt-0.5">{tx(lang, '5 modèles prêts · 3 formats HD PNG (Carré WhatsApp, Vertical TikTok/Facebook, A4 Impression).', 'Modèles 5 · Formats HD PNG 3 (WhatsApp, TikTok/Facebook, A4).', '5 ready templates · 3 HD PNG formats (WhatsApp Square, Vertical TikTok/Facebook, A4 Print).', 'Violezo 5 · Umbizo 3 za HD PNG.')}</p>
                </div>

                <div>
                  <p className="font-bold text-slate-700 mb-1.5">{tx(lang, '1. Choisir un Modèle :', '1. Pona Modèle :', '1. Choose Template:', '1. Chagua Kiolezo:')}</p>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {(Object.keys(POSTER_TEMPLATES) as PosterTemplate[]).map((tplKey) => {
                      const tpl = POSTER_TEMPLATES[tplKey];
                      const active = posterTemplate === tplKey;
                      return (
                        <button
                          key={tplKey}
                          type="button"
                          onClick={() => {
                            setPosterTemplate(tplKey);
                            setPosterSubtitle(tpl.defaultSubtitle);
                          }}
                          className={`p-2 rounded-xl border text-left font-bold ${
                            active ? 'bg-[#071A3E] text-white border-[#071A3E]' : 'bg-slate-50 text-[#071A3E] border-slate-200'
                          }`}
                        >
                          {tpl.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <p className="font-bold text-slate-700 mb-1.5">{tx(lang, "2. Format d'export PNG :", '2. Format ya kobimisa PNG :', '2. PNG Export Format:', '2. Umbizo wa PNG:')}</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                    {(Object.keys(POSTER_DIMENSIONS) as PosterFormat[]).map((fmtKey) => (
                      <button
                        key={fmtKey}
                        type="button"
                        onClick={() => setPosterFormat(fmtKey)}
                        className={`p-2 rounded-xl border font-extrabold ${
                          posterFormat === fmtKey
                            ? 'bg-[#00C2A8] text-[#071A3E] border-[#00C2A8]'
                            : 'bg-white text-[#071A3E] border-slate-300'
                        }`}
                      >
                        {POSTER_DIMENSIONS[fmtKey].label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Titre principal *', 'Motó ya likambo *', 'Main title *', 'Kichwa kikuu *')}</label>
                    <input
                      type="text"
                      value={posterTitle}
                      onChange={(e) => setPosterTitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Sous-titre / Détails', 'Ndimbola / Makambo', 'Subtitle / Details', 'Maelezo')}</label>
                    <textarea
                      rows={2}
                      value={posterSubtitle}
                      onChange={(e) => setPosterSubtitle(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2"
                    />
                  </div>
                  <input
                    type="text"
                    value={posterPriceLabel}
                    onChange={(e) => setPosterPriceLabel(e.target.value)}
                    placeholder={tx(lang, 'Pastille Prix / Promo (ex. 25 000 CDF)', 'Ntalo / Promo (ex. 25 000 CDF)', 'Price / Promo badge (e.g. 25,000 CDF)', 'Lebo ya Bei (mf. 25,000 CDF)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                  />
                  <input
                    type="text"
                    value={posterWhatsapp}
                    onChange={(e) => setPosterWhatsapp(e.target.value)}
                    placeholder={tx(lang, "Numéro WhatsApp sur l'affiche", 'Nimero WhatsApp na affiche', 'WhatsApp number on poster', 'Namba ya WhatsApp')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                  <input
                    type="text"
                    value={posterMatricule}
                    onChange={(e) => setPosterMatricule(e.target.value)}
                    placeholder={tx(lang, 'Matricule affiché (ex. NAYO-EX-001)', 'Matricule (ex. NAYO-EX-001)', 'Displayed ID (e.g. NAYO-EX-001)', 'Nambari (mf. NAYO-EX-001)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                  />
                  <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50 font-bold">
                    <Upload className="w-4 h-4 text-[#00C2A8]" />
                    <span>{posterPhotoDataUrl ? tx(lang, 'Photo importée ✓', 'Photo ekoti ✓', 'Photo imported ✓', 'Picha imepakiwa ✓') : tx(lang, 'Importer photo réelle', 'Kotisa photo ya solo', 'Import real photo', 'Pakia picha halisi')}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const url = await compressImageFile(f, 1200, 0.85);
                        setPosterPhotoDataUrl(url);
                      }}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadPosterPng(posterPreviewUrl)}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                  >
                    <Download className="w-4 h-4" />
                    {tx(lang, 'TÉLÉCHARGER PNG HD', 'KITISA PNG HD', 'DOWNLOAD HD PNG', 'PAKUA PNG HD')}
                  </button>
                  <button
                    type="button"
                    disabled={posterBusy}
                    onClick={() => void handleSavePoster()}
                    className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-white font-extrabold"
                  >
                    {posterBusy ? tx(lang, 'Sauvegarde...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...') : tx(lang, 'SAUVEGARDER DANS GALERIE', 'BOMBA NA GALERIE', 'SAVE TO GALLERY', 'HIFADHI KWENYE GALERI')}
                  </button>
                  <a
                    href={`https://wa.me/?text=${shareSummary}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white font-bold"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    WhatsApp
                  </a>
                  <a
                    href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent('https://www.nayopro.pro')}&quote=${shareSummary}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-600 text-white font-bold"
                  >
                    Facebook
                  </a>
                  <a
                    href="https://www.tiktok.com/upload"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white font-bold"
                  >
                    TikTok
                  </a>
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col items-center justify-center space-y-3 shadow-sm">
                <p className="text-xs font-extrabold text-[#071A3E] uppercase tracking-wide">
                  {tx(lang, 'Aperçu Direct HD', 'Tala Direct HD', 'Live HD Preview', 'Hakiki ya HD')} ({POSTER_DIMENSIONS[posterFormat].label})
                </p>
                <canvas ref={posterCanvasRef} className="hidden" />
                {posterPreviewUrl ? (
                  <img
                    src={posterPreviewUrl}
                    alt="Aperçu Affiche HD NAYOPRO"
                    className="max-h-[500px] w-auto rounded-2xl border border-slate-200 shadow-lg object-contain"
                  />
                ) : (
                  <div className="h-64 flex items-center justify-center text-xs text-slate-400">{tx(lang, 'Génération du rendu HD...', 'Ezali kosala HD...', 'Generating HD render...', 'Inatengeneza HD...')}</div>
                )}
              </div>
            </div>

            {/* GALERIE DES AFFICHES SAUVEGARDÉES */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Affiches Sauvegardées', 'Ba Affiches Ebombami', 'Saved Posters', 'Mabango Yaliyohifadhiwa')} ({(data.marketingPosters || []).length})
              </h3>
              {(data.marketingPosters || []).length === 0 ? (
                <p className="text-slate-500">{tx(lang, "Aucune affiche sauvegardée pour l'instant.", 'Affiche moko te ebombami sikoyo.', 'No saved posters yet.', 'Hakuna bango bado.')}</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {(data.marketingPosters || []).map((ps) => (
                    <div key={ps.id} className="rounded-xl border border-slate-200 p-3 space-y-2">
                      {ps.previewDataUrl && (
                        <img src={ps.previewDataUrl} alt={ps.title} className="w-full h-44 object-contain rounded-lg bg-slate-950" />
                      )}
                      <p className="font-bold text-[#071A3E] truncate">{ps.title}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {ps.format} · {POSTER_TEMPLATES[ps.template]?.label || ps.template}
                      </p>
                      <div className="flex gap-1.5">
                        {ps.previewDataUrl && (
                          <button
                            type="button"
                            disabled={isLocked(`dl-poster-${ps.id}`)}
                            onClick={() =>
                              void runLocked(
                                `dl-poster-${ps.id}`,
                                () => handleDownloadPosterPng(ps.previewDataUrl!, `affiche-${ps.id}.png`),
                                { minSpinnerMs: 280 }
                              )
                            }
                            className="flex-1 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                          >
                            <BusyLabel
                              busy={isLocked(`dl-poster-${ps.id}`)}
                              label={tx(lang, 'Télécharger', 'Kitisa', 'Download', 'Pakua')}
                              loadingText={tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...')}
                              icon={<Download className="w-3 h-3" />}
                            />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void api.adminDeletePoster(ps.id).then(() => loadOverview())}
                          className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* MENU 6 : GESTION DÉPARTEMENTS & SERVICES / PRODUITS MARCHÉ       */}
      {/* ================================================================ */}
      {menu === 'catalogue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['departments', `${tx(lang, 'Gestion Départements & Services', 'Boyangeli Départements & Misala', 'Departments & Services Management', 'Usimamizi wa Idara & Huduma')} (${data.departments.length})`],
                ['services', tx(lang, 'Services par Départements & Services', 'Misala na Départements', 'Services by Department', 'Huduma kwa Idara')],
                ['products', `${tx(lang, 'Produits Marché', 'Biloko ya Zando', 'Market Products', 'Bidhaa za Soko')} (${data.materials.length})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCatalogTab(k)}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold ${
                  catalogTab === k ? 'bg-[#071A3E] text-white' : 'bg-white border border-slate-200 text-[#071A3E]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {catalogTab === 'departments' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <form onSubmit={handleAddDept} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Créer un Poste / Département & Service', 'Bakisa Poste / Département & Misala', 'Create Post / Department & Service', 'Unda Kazi / Idara & Huduma')}
                </h3>
                <input
                  type="text"
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder={tx(lang, 'Nom du poste / département *', 'Kombo ya poste / département *', 'Post / Department name *', 'Jina la kazi / idara *')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newDeptDesc}
                  onChange={(e) => setNewDeptDesc(e.target.value)}
                  placeholder={tx(lang, 'Description détaillée', 'Ndimbola ya malamu', 'Description', 'Maelezo')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newDeptServices}
                  onChange={(e) => setNewDeptServices(e.target.value)}
                  placeholder={tx(lang, 'Métiers (séparés par virgule)', 'Misala (ekabwami na virgule)', 'Trades (comma separated)', 'Kazi (tenganisha kwa mkato)')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newDeptProvince}
                    onChange={(e) => {
                      const p = e.target.value;
                      setNewDeptProvince(p);
                      setNewDeptCommune((DRC_PROVINCE_CITIES[p] || ['Toutes'])[0]);
                    }}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                  >
                    {DRC_PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newDeptCommune}
                    onChange={(e) => setNewDeptCommune(e.target.value)}
                    placeholder="Commune / Ville"
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <input
                  type="number"
                  min={0}
                  value={newDeptPrice}
                  onChange={(e) => setNewDeptPrice(e.target.value)}
                  placeholder={tx(lang, 'Prix de base (CDF)', 'Ntalo (CDF)', 'Base price (CDF)', 'Bei ya msingi (CDF)')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num"
                />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 font-bold text-[#071A3E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newDeptPriority}
                      onChange={(e) => setNewDeptPriority(e.target.checked)}
                    />
                    <span>Prioritaire (À la une)</span>
                  </label>
                  <label className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-[#071A3E] cursor-pointer">
                    {newDeptPhoto ? 'Photo ✓' : 'Photo (50 Mo)'}
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const chk = validatePhotoFile(f);
                        if (!chk.ok) {
                          setActionError(chk.error);
                          return;
                        }
                        const comp = await compressPhotoForBillboard(f);
                        const url = await uploadBillboardMediaToStorage(comp).catch(() => '');
                        if (url) setNewDeptPhoto(url);
                      }}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
                >
                  {tx(lang, 'Créer le Poste / Département', 'Bakisa Poste / Département', 'Create Post / Department', 'Unda Idara na Huduma')}
                </button>
              </form>

              <div className="lg:col-span-2 space-y-3">
                {editingDept && (
                  <form onSubmit={handleSaveEditDept} className="bg-amber-50 border border-[#071A3E] rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <strong>{tx(lang, 'Modifier le Poste / Département', 'Bongola Poste / Département', 'Edit Post / Department', 'Hariri')} : {editingDept.name}</strong>
                      <button type="button" onClick={() => setEditingDept(null)}><X className="w-4 h-4" /></button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={editingDept.name}
                        onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                        placeholder="Nom du poste *"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                      />
                      <input
                        type="number"
                        min={0}
                        value={editingDept.basePriceCdf}
                        onChange={(e) => setEditingDept({ ...editingDept, basePriceCdf: e.target.value })}
                        placeholder="Prix de base (CDF)"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                      />
                      <select
                        value={editingDept.province}
                        onChange={(e) => setEditingDept({ ...editingDept, province: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      >
                        {DRC_PROVINCES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editingDept.commune}
                        onChange={(e) => setEditingDept({ ...editingDept, commune: e.target.value })}
                        placeholder="Commune / Ville"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                    </div>
                    <input
                      type="text"
                      value={editingDept.services}
                      onChange={(e) => setEditingDept({ ...editingDept, services: e.target.value })}
                      placeholder="Catégories / Métiers (séparés par virgule)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                    />
                    <textarea
                      rows={2}
                      value={editingDept.description}
                      onChange={(e) => setEditingDept({ ...editingDept, description: e.target.value })}
                      placeholder="Description du poste / département..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 font-bold text-[#071A3E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingDept.priority}
                          onChange={(e) => setEditingDept({ ...editingDept, priority: e.target.checked })}
                        />
                        <span>Prioritaire</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-[#071A3E] cursor-pointer">
                          {editingDept.photoDataUrl ? 'Changer photo (50 Mo)' : 'Ajouter photo (50 Mo)'}
                          <input
                            type="file"
                            accept={PHOTO_ONLY_INPUT_ACCEPT}
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              const chk = validatePhotoFile(f);
                              if (!chk.ok) {
                                setActionError(chk.error);
                                return;
                              }
                              const comp = await compressPhotoForBillboard(f);
                              const url = await uploadBillboardMediaToStorage(comp).catch(() => '');
                              if (url) setEditingDept((prev) => (prev ? { ...prev, photoDataUrl: url } : prev));
                            }}
                          />
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold">
                          {tx(lang, 'Enregistrer', 'Bomba', 'Save', 'Hifadhi')}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.departments.map((d) => (
                    <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold ${d.active ? 'text-[#00C2A8]' : 'text-amber-700'}`}>
                          {d.active ? tx(lang, 'Actif', 'Azali', 'Active', 'Hai') : tx(lang, 'Désactivé', 'Etelemi', 'Disabled', 'Imezimwa')}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {d.province || 'Kinshasa'} · {d.commune || 'Toutes'} · {d.basePriceCdf ? `${d.basePriceCdf.toLocaleString('fr-FR')} CDF` : `${d.services.length} métiers`}
                        </span>
                      </div>
                      <p className="font-display font-bold text-sm text-[#071A3E]">{d.name}</p>
                      <p className="text-xs text-slate-500 line-clamp-2">{d.description || d.services.join(', ')}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingDept({
                              id: d.id,
                              name: d.name,
                              description: d.description,
                              services: d.services.join(', '),
                              priority: d.priority,
                              basePriceCdf: String(d.basePriceCdf || ''),
                              province: d.province || 'Kinshasa',
                              commune: d.commune || 'Toutes',
                              photoDataUrl: d.photoDataUrl || '',
                            })
                          }
                          className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-bold"
                        >
                          {tx(lang, 'Modifier', 'Bongola', 'Edit', 'Hariri')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void api.adminToggleDepartment(d.id).then(() => { loadOverview(); onDataChanged(); })}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 text-[11px] font-bold"
                        >
                          {d.active ? tx(lang, 'Désactiver', 'Telemisa', 'Disable', 'Zima') : tx(lang, 'Activer', 'Fungola', 'Activate', 'Washa')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void api.adminDeleteDepartment(d.id).then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 text-[11px] font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {catalogTab === 'services' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <form onSubmit={handleAddServiceToDept} className="flex flex-col sm:flex-row gap-2">
                <select
                  value={serviceDeptTargetId}
                  onChange={(e) => setServiceDeptTargetId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white font-bold"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newServiceInput}
                  onChange={(e) => setNewServiceInput(e.target.value)}
                  placeholder={tx(lang, 'Nouveau métier / service à ajouter...', 'Mosala ya sika ya kobakisa...', 'New trade / service to add...', 'Kazi / huduma mpya ya kuongeza...')}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap"
                >
                  {tx(lang, '+ Ajouter Service', '+ Bakisa Mosala', '+ Add Service', '+ Ongeza Huduma')}
                </button>
              </form>
              <div className="space-y-3">
                {data.departments.map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <p className="font-bold text-xs text-[#071A3E]">{d.name}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {d.services.map((srv) => (
                        <span
                          key={srv}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs text-slate-800 font-semibold"
                        >
                          {srv}
                          <button
                            type="button"
                            onClick={() => void handleRemoveServiceFromDept(d, srv)}
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`${tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')} ${srv}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {catalogTab === 'products' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <form onSubmit={handleCreateMaterialSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Ajouter un Produit Marché', 'Bakisa Eloko na Zando', 'Add Market Product', 'Ongeza Bidhaa ya Soko')}</h3>
                <input
                  type="text"
                  required
                  value={newMatName}
                  onChange={(e) => setNewMatName(e.target.value)}
                  placeholder={tx(lang, 'Nom du produit *', 'Kombo ya eloko *', 'Product name *', 'Jina la bidhaa *')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    required
                    min={1}
                    value={newMatPrice}
                    onChange={(e) => setNewMatPrice(e.target.value)}
                    placeholder={tx(lang, 'Prix CDF *', 'Ntalo CDF *', 'Price CDF *', 'Bei CDF *')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num"
                  />
                  <input
                    type="text"
                    value={newMatUnit}
                    onChange={(e) => setNewMatUnit(e.target.value)}
                    placeholder={tx(lang, 'Unité (Sac, m³...)', 'Unité (Saki, m³...)', 'Unit (Bag, m³...)', 'Kipimo (Mfuko...)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newMatCategory}
                    onChange={(e) => setNewMatCategory(e.target.value)}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white font-bold"
                  >
                    <option value="Matériaux">Matériaux</option>
                    <option value="Boutique">Boutique</option>
                    <option value="Location Grue">Location / Engin</option>
                    <option value="Électronique">Électronique</option>
                    <option value="Outillage">Outillage</option>
                  </select>
                  <input
                    type="text"
                    value={newMatSupplier}
                    onChange={(e) => setNewMatSupplier(e.target.value)}
                    placeholder={tx(lang, 'Fournisseur', 'Moteki', 'Supplier', 'Msambazaji')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="tel"
                  value={newMatPhone}
                  onChange={(e) => setNewMatPhone(e.target.value)}
                  placeholder={tx(lang, 'Téléphone WhatsApp', 'Telefone WhatsApp', 'WhatsApp Phone', 'Simu WhatsApp')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newMatProvince}
                    onChange={(e) => {
                      setNewMatProvince(e.target.value);
                      setNewMatCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                    }}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                  >
                    {DRC_PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newMatCommune}
                    onChange={(e) => setNewMatCommune(e.target.value)}
                    placeholder={tx(lang, 'Commune', 'Komini', 'Municipality', 'Wilaya')}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={newMatDesc}
                  onChange={(e) => setNewMatDesc(e.target.value)}
                  placeholder="Description du produit..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-center text-[#071A3E] cursor-pointer">
                    {newMatPhoto ? 'Photo 50 Mo ✓' : '+ Photo (50 Mo)'}
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      disabled={matUploading}
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadMaterialMedia(e.target.files?.[0] || null, 'PHOTO', 'CREATE');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <label className="px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 font-bold text-center text-blue-900 cursor-pointer">
                    {newMatVideo ? 'Vidéo 500 Mo ✓' : '+ Vidéo (500 Mo)'}
                    <input
                      type="file"
                      accept="video/*"
                      disabled={matUploading}
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadMaterialMedia(e.target.files?.[0] || null, 'VIDEO', 'CREATE');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {(matUploading || matUploadProgress !== null) && (
                  <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-300 space-y-1 text-[11px] font-bold text-[#071A3E]">
                    <div className="flex justify-between">
                      <span>{matUploadLabel || 'Chargement média...'}</span>
                      <span>{matUploadProgress ?? 0}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, matUploadProgress ?? 0)}%` }} />
                    </div>
                  </div>
                )}
                <button type="submit" disabled={matUploading} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold disabled:opacity-50">
                  {tx(lang, 'Ajouter Produit', 'Bakisa Eloko', 'Add Product', 'Ongeza Bidhaa')}
                </button>
              </form>

              <div className="lg:col-span-2 space-y-3">
                {editingMat && (
                  <form onSubmit={handleSaveEditMaterial} className="bg-amber-50 border-2 border-[#071A3E] rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <strong>{tx(lang, 'Modifier Produit Complet', 'Bongola Eloko', 'Edit Product', 'Hariri')} : {editingMat.name}</strong>
                      <button type="button" onClick={() => setEditingMat(null)}><X className="w-4 h-4" /></button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        required
                        value={editingMat.name}
                        onChange={(e) => setEditingMat({ ...editingMat, name: e.target.value })}
                        placeholder="Nom du produit *"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        value={editingMat.priceCdf}
                        onChange={(e) => setEditingMat({ ...editingMat, priceCdf: Number(e.target.value) || 0 })}
                        placeholder="Prix CDF *"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                      />
                      <input
                        type="text"
                        value={editingMat.category}
                        onChange={(e) => setEditingMat({ ...editingMat, category: e.target.value })}
                        placeholder="Catégorie"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <input
                        type="text"
                        value={editingMat.supplier}
                        onChange={(e) => setEditingMat({ ...editingMat, supplier: e.target.value })}
                        placeholder="Vendeur / Fournisseur"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <input
                        type="tel"
                        value={editingMat.sellerPhone || editingMat.whatsapp || ''}
                        onChange={(e) => setEditingMat({ ...editingMat, sellerPhone: e.target.value, whatsapp: e.target.value })}
                        placeholder="WhatsApp vendeur"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                      />
                      <input
                        type="text"
                        value={editingMat.unit}
                        onChange={(e) => setEditingMat({ ...editingMat, unit: e.target.value })}
                        placeholder="Unité"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <select
                        value={editingMat.province || 'Kinshasa'}
                        onChange={(e) => setEditingMat({ ...editingMat, province: e.target.value })}
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      >
                        {DRC_PROVINCES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editingMat.commune}
                        onChange={(e) => setEditingMat({ ...editingMat, commune: e.target.value, stockCommune: e.target.value })}
                        placeholder="Commune / Ville"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-300 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingMat.inStock}
                          onChange={(e) => setEditingMat({ ...editingMat, inStock: e.target.checked })}
                        />
                        <span>En stock / Actif</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={editingMat.description || ''}
                      onChange={(e) => setEditingMat({ ...editingMat, description: e.target.value })}
                      placeholder="Description du produit..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                        {(editingMat.photoUrl || editingMat.photoDataUrl) ? 'Changer Photo (50 Mo)' : '+ Photo (50 Mo)'}
                        <input
                          type="file"
                          accept={PHOTO_ONLY_INPUT_ACCEPT}
                          disabled={matUploading}
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadMaterialMedia(e.target.files?.[0] || null, 'PHOTO', 'EDIT');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                        {(editingMat.videoUrl || editingMat.videoDataUrl) ? 'Changer Vidéo (500 Mo)' : '+ Vidéo (500 Mo)'}
                        <input
                          type="file"
                          accept="video/*"
                          disabled={matUploading}
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadMaterialMedia(e.target.files?.[0] || null, 'VIDEO', 'EDIT');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {(editingMat.videoUrl || editingMat.videoDataUrl) && (
                        <button
                          type="button"
                          onClick={() => setEditingMat({ ...editingMat, videoUrl: '', videoDataUrl: '' })}
                          className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 font-bold"
                        >
                          Retirer vidéo
                        </button>
                      )}
                      <button type="submit" disabled={matUploading} className="ml-auto px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold disabled:opacity-50">
                        {tx(lang, 'Enregistrer Modifications', 'Bomba', 'Save', 'Hifadhi')}
                      </button>
                    </div>
                    {(matUploading || matUploadProgress !== null) && (
                      <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-300 space-y-1 text-[11px] font-bold text-[#071A3E]">
                        <div className="flex justify-between">
                          <span>{matUploadLabel || 'Chargement média...'}</span>
                          <span>{matUploadProgress ?? 0}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, matUploadProgress ?? 0)}%` }} />
                        </div>
                      </div>
                    )}
                  </form>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.materials.map((m) => (
                    <div key={m.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-[#071A3E] truncate">{m.name}</p>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${m.inStock ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-200 text-slate-700'}`}>
                          {m.inStock ? 'ACTIF' : 'DÉSACTIVÉ'}
                        </span>
                      </div>
                      <p className="text-slate-500">
                        {m.category} · {m.supplier} · {m.province} ({m.commune})
                      </p>
                      <MultiPrice amountCdf={m.priceCdf} size="xs" />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() => setEditingMat({ ...m })}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 font-bold"
                        >
                          {tx(lang, 'Modifier', 'Bongola', 'Edit', 'Hariri')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void api.adminUpdateMaterial(m.id, { inStock: !m.inStock }).then(async (r) => {
                              await publishMaterialOnline(r.material, { requireGoogleAuth: false }).catch(() => {});
                              loadOverview();
                              onDataChanged();
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 font-bold"
                        >
                          {m.inStock ? 'Désactiver' : 'Activer'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteMaterial(m.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 7 : ESPACE NAYO (CRÉER + MODIFIER + MASQUER + RÉPONDRE)     */}
      {/* ================================================================ */}
      {menu === 'espace' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Espace NAYO', 'Esika ya NAYO', 'NAYO Space', 'Nafasi ya NAYO')} ({data.espacePosts?.length || 0} {tx(lang, 'publications', 'makomi', 'posts', 'machapisho')})
            </h2>
            <button
              type="button"
              onClick={() => setNewEspaceOpen((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
            >
              {newEspaceOpen ? 'Fermer' : '+ Créer une publication Admin'}
            </button>
          </div>

          {newEspaceOpen && (
            <form onSubmit={handleCreateEspaceAdmin} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={newEspaceType}
                  onChange={(e) => setNewEspaceType(e.target.value as EspacePost['type'])}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="TRAVAIL">TRAVAIL / RÉALISATION</option>
                  <option value="VENTE">VENTE MATÉRIAUX</option>
                  <option value="DEMANDE">DEMANDE</option>
                </select>
                <input
                  type="text"
                  required
                  value={newEspaceTitle}
                  onChange={(e) => setNewEspaceTitle(e.target.value)}
                  placeholder="Titre de la publication *"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white sm:col-span-2 font-bold"
                />
                <select
                  value={newEspaceProvince}
                  onChange={(e) => {
                    const p = e.target.value;
                    setNewEspaceProvince(p);
                    setNewEspaceCommune((DRC_PROVINCE_CITIES[p] || ['Centre-Ville'])[0]);
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newEspaceCommune}
                  onChange={(e) => setNewEspaceCommune(e.target.value)}
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <input
                  type="number"
                  min={0}
                  value={newEspacePriceCdf}
                  onChange={(e) => setNewEspacePriceCdf(e.target.value)}
                  placeholder="Prix CDF (optionnel)"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                />
              </div>
              <textarea
                rows={2}
                required
                value={newEspaceDesc}
                onChange={(e) => setNewEspaceDesc(e.target.value)}
                placeholder="Description détaillée *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                  {newEspacePhotoUrl ? 'Photo 50 Mo ✓' : '+ Photo (50 Mo)'}
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'PHOTO', 'CREATE');
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                  {newEspaceVideoUrl ? 'Vidéo 500 Mo ✓' : '+ Vidéo (500 Mo)'}
                  <input
                    type="file"
                    accept="video/*"
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'VIDEO', 'CREATE');
                      e.target.value = '';
                    }}
                  />
                </label>
                <button type="submit" disabled={espaceUploading} className="ml-auto px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
                  Publier dans Espace NAYO
                </button>
              </div>
              {espaceUploading && espaceUploadProgress !== null && (
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, espaceUploadProgress)}%` }} />
                </div>
              )}
            </form>
          )}

          {editingEspacePost && (
            <form onSubmit={handleSaveEditEspace} className="p-4 rounded-2xl bg-amber-50 border-2 border-[#071A3E] space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <strong>Modifier Publication : {editingEspacePost.title}</strong>
                <button type="button" onClick={() => setEditingEspacePost(null)}><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={editingEspacePost.type}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, type: e.target.value as EspacePost['type'] })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="TRAVAIL">TRAVAIL</option>
                  <option value="VENTE">VENTE</option>
                  <option value="DEMANDE">DEMANDE</option>
                </select>
                <input
                  type="text"
                  required
                  value={editingEspacePost.title}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, title: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white sm:col-span-2 font-bold"
                />
                <input
                  type="text"
                  value={editingEspacePost.province}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, province: e.target.value })}
                  placeholder="Province"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <input
                  type="text"
                  value={editingEspacePost.commune}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, commune: e.target.value })}
                  placeholder="Commune"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <input
                  type="number"
                  value={editingEspacePost.priceCdf}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, priceCdf: e.target.value })}
                  placeholder="Prix CDF"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                />
              </div>
              <textarea
                rows={2}
                required
                value={editingEspacePost.description}
                onChange={(e) => setEditingEspacePost({ ...editingEspacePost, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                  {editingEspacePost.photoDataUrl ? 'Changer Photo (50 Mo)' : '+ Photo (50 Mo)'}
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'PHOTO', 'EDIT');
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                  {editingEspacePost.videoUrl ? 'Changer Vidéo (500 Mo)' : '+ Vidéo (500 Mo)'}
                  <input
                    type="file"
                    accept="video/*"
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'VIDEO', 'EDIT');
                      e.target.value = '';
                    }}
                  />
                </label>
                <button type="submit" disabled={espaceUploading} className="ml-auto px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold">
                  Enregistrer Modifications
                </button>
              </div>
              {espaceUploading && espaceUploadProgress !== null && (
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, espaceUploadProgress)}%` }} />
                </div>
              )}
            </form>
          )}

          {!data.espacePosts || data.espacePosts.length === 0 ? (
            <p className="text-xs text-slate-500">{tx(lang, 'Aucune publication Espace NAYO.', 'Likomi moko te na Espace NAYO.', 'No NAYO Space posts.', 'Hakuna chapisho.')}</p>
          ) : (
            <div className="space-y-3">
              {data.espacePosts.map((post) => (
                <div
                  key={post.id}
                  className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
                    post.reported ? 'border-red-300 bg-red-50/40' : post.hidden ? 'border-slate-300 bg-slate-50 opacity-80' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#071A3E] text-white font-extrabold text-[10px]">
                          {post.type}
                        </span>
                        <span className="font-bold text-slate-900">{post.title}</span>
                        {post.pinned && (
                          <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#071A3E] font-extrabold text-[10px]">
                            {tx(lang, 'ÉPINGLÉ', 'EKANGAMI', 'PINNED', 'IMEBANDIKWA')}
                          </span>
                        )}
                        {post.hidden && (
                          <span className="px-2 py-0.5 rounded bg-slate-700 text-white font-extrabold text-[10px]">
                            MASQUÉ
                          </span>
                        )}
                        {post.reported && (
                          <span className="px-2 py-0.5 rounded bg-red-600 text-white font-extrabold text-[10px]">
                            {tx(lang, 'SIGNALÉ', 'EFUNDAMI', 'REPORTED', 'IMERIPOTIWA')}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600">{post.description}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {tx(lang, 'Par', 'Na', 'By', 'Na')} {post.authorName} ({post.authorMatricule}) · {post.province} / {post.commune}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEspaceDetailModal(post)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-[#071A3E]"
                      >
                        {tx(lang, 'Voir', 'Tala', 'View', 'Tazama')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingEspacePost({
                            id: post.id,
                            type: post.type,
                            title: post.title,
                            description: post.description,
                            province: post.province,
                            commune: post.commune,
                            priceCdf: post.priceCdf ? String(post.priceCdf) : '',
                            photoDataUrl: post.photoDataUrl || '',
                            videoUrl: post.videoUrl || '',
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 font-bold"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateEspace(post.id, post.hidden ? 'show' : 'hide').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-800 font-bold"
                      >
                        {post.hidden ? 'Réactiver / Afficher' : 'Désactiver / Masquer'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateEspace(post.id, post.pinned ? 'unpin' : 'pin').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 font-bold"
                      >
                        {post.pinned ? tx(lang, 'Désépingler', 'Longola libanga', 'Unpin', 'Bandua') : tx(lang, 'Épingler', 'Kanga likolo', 'Pin', 'Bandika')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBlockUser(post.authorUserId, 'BLOCK', `Espace NAYO: ${post.title}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                      >
                        {tx(lang, 'Bloquer auteur', 'Kanga mokomi', 'Block author', 'Zuia mwandishi')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateEspace(post.id, 'delete').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                      </button>
                    </div>
                  </div>

                  {/* Admin Répondre */}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={espaceReplyDrafts[post.id] || ''}
                      onChange={(e) =>
                        setEspaceReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      placeholder={tx(lang, 'Répondre en tant que Administrateur NAYOPRO...', 'Yanola lokola Administrateur NAYOPRO...', 'Reply as NAYOPRO Administrator...', 'Jibu kama Msimamizi...')}
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = (espaceReplyDrafts[post.id] || '').trim();
                        if (!txt) return;
                        void api.adminReplyEspacePost(post.id, txt).then(() => {
                          setEspaceReplyDrafts((prev) => ({ ...prev, [post.id]: '' }));
                          setActionNotice(tx(lang, 'Réponse Administrateur NAYOPRO publiée.', 'Eyano ya Administrateur NAYOPRO ebimi.', 'NAYOPRO Administrator reply published.', 'Jibu limechapishwa.'));
                          loadOverview();
                          onDataChanged();
                        });
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold whitespace-nowrap"
                    >
                      {tx(lang, 'Répondre Admin', 'Yanola Admin', 'Admin Reply', 'Jibu la Admin')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 8 : SOS + SÉCURITÉ + TRAÇABILITÉ + POSTULANTS CV + APPELS */}
      {/* ================================================================ */}
      {menu === 'security' && (
        <div className="space-y-6">
          {/* 0. [ SÉCURITÉ - TENTATIVES BLOQUÉES ] EN DIRECT */}
          {(() => {
            const attMap = new Map<string, BlockedAttemptRecord>();
            for (const a of data.blockedAttempts || []) attMap.set(a.id, a);
            for (const a of firestoreBlockedAttempts) attMap.set(a.id, a);
            const allBlocked = Array.from(attMap.values()).sort(
              (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
            );
            return (
              <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-extrabold text-base text-[#071A3E] flex items-center gap-2">
                      <Lock className="w-5 h-5 text-red-600" />
                      [ {tx(lang, 'SÉCURITÉ - TENTATIVES BLOQUÉES', 'BOBATELI - MEKANO EBOYAMI', 'SECURITY - BLOCKED ATTEMPTS')} ] ({allBlocked.length})
                    </h2>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {tx(
                        lang,
                        'Surveillance temps réel des références en double, faux numéros, captures expirées ou incomplètes.',
                        'Bolandi ya ba références ya kokosa, ba nimero ya lokuta mpe ba captures ya kala.',
                        'Live feed of duplicate references, wrong recipient numbers, expired or cropped screenshots.'
                      )}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-xl bg-red-100 text-red-900 font-mono-num text-xs font-extrabold">
                    {allBlocked.filter((a) => !a.reviewed).length} {tx(lang, 'non vérifiées', 'etalami te', 'unreviewed')}
                  </span>
                </div>

                {allBlocked.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    {tx(lang, 'Aucune tentative suspecte détectée.', 'Likambo ya mabe moko te.', 'No suspicious attempts detected.')}
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                    {allBlocked.map((att) => (
                      <div
                        key={att.id}
                        className={`rounded-2xl border p-3.5 text-xs space-y-2 ${
                          att.reviewed ? 'bg-slate-50 border-slate-200' : 'bg-red-50/80 border-red-300'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-red-700 text-white font-mono-num font-extrabold text-[10px]">
                              {att.reasonCode}
                            </span>
                            <strong className="text-[#071A3E]">{att.userName || '-'}</strong>
                            <span className="font-mono-num text-slate-600">{att.userPhone || '-'}</span>
                          </div>
                          <span className="text-[11px] font-mono-num text-slate-600">
                            {formatDateTimeExactCongo(att.createdAt, lang).full}
                          </span>
                        </div>
                        <p className="font-mono-num text-slate-800">
                          {att.operator} · Réf: <strong>{att.transactionRef || '-'}</strong>
                          {att.paidAmountCdf ? ` · ${formatSpaced(att.paidAmountCdf)} CDF` : ''}
                          {att.recipientPhone ? ` · Dest: ${att.recipientPhone}` : ''}
                        </p>
                        <p className="text-slate-700 font-semibold">{att.detail}</p>
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {!att.reviewed ? (
                            <button
                              type="button"
                              onClick={() => void handleReviewBlockedAttempt(att.id)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                            >
                              {tx(lang, 'MARQUER VÉRIFIÉ', 'TALA', 'MARK REVIEWED')}
                            </button>
                          ) : (
                            <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold text-[11px]">
                              ✓ {tx(lang, 'Vérifié', 'Etalami', 'Reviewed')}
                            </span>
                          )}
                          {att.userId && att.userId !== 'guest' && (
                            <button
                              type="button"
                              onClick={() => att.userId && void handleBlockUser(att.userId, 'BLOCK', `Sécurité: ${att.reasonCode}`)}
                              className="px-3 py-1.5 rounded-xl bg-red-600 text-white font-extrabold"
                            >
                              {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK')}
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })()}

          {/* 1. ALERTES SOS (SERVEUR + FIRESTORE TEMPS RÉEL) */}
          <div className="bg-white rounded-2xl border-2 border-red-400 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-extrabold text-base text-red-900 flex items-center gap-2">
                <ShieldAlert className="w-5 h-5 text-red-600" />
                {tx(lang, 'Alertes SOS Urgence', 'Bikelelo ya SOS Urgence', 'SOS Emergency Alerts', 'Arifa za Dharura SOS')} ({(data.sosAlerts?.length || 0) + firestoreSosAlerts.length}) — {tx(lang, 'Traçabilité 24h/24', 'Bolandi 24h/24', '24/7 Traceability', 'Ufuatiliaji 24/7')}
              </h2>
              <button
                type="button"
                disabled={loadingFirestoreAdmin}
                onClick={() => void loadFirestoreAdminData(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {loadingFirestoreAdmin ? tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...') : tx(lang, 'Actualiser SOS & Candidats Firebase', 'Zongisa SOS & Candidats Firebase', 'Refresh SOS & Firebase Applicants', 'Sasisha SOS & Waombaji')}
              </button>
            </div>

            {firestoreSosAlerts.length > 0 && (
              <div className="space-y-2.5">
                <p className="text-[11px] font-extrabold uppercase tracking-wide text-red-700">
                  {tx(lang, 'Alertes SOS Firestore en direct', 'Bikelelo SOS Firestore sikoyo', 'Live Firestore SOS Alerts', 'Arifa za SOS za Moja kwa Moja')} ({firestoreSosAlerts.length})
                </p>
                {firestoreSosAlerts.map((fsSos) => (
                  <div key={fsSos.id} className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-red-950">
                        <span className="px-2 py-0.5 rounded bg-red-700 text-white font-mono-num mr-2">
                          FIRESTORE-SOS
                        </span>
                        {fsSos.reporterName} {fsSos.reporterMatricule ? `(${fsSos.reporterMatricule})` : ''} · {fsSos.reporterPhone || tx(lang, 'Tél non saisi', 'Telefone ekomami te', 'Phone not entered', 'Simu haijawekwa')}
                      </span>
                      <span className="px-2.5 py-0.5 rounded font-extrabold bg-white border border-red-300 text-red-800">
                        {fsSos.status} · {formatDateTimeFr(fsSos.createdAt)}
                      </span>
                    </div>
                    <p className="font-semibold text-red-950">
                      {tx(lang, 'Position', 'Esika', 'Location', 'Mahali')} : {fsSos.commune} {fsSos.note ? `· ${fsSos.note}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {fsSos.mapsUrl && (
                        <a
                          href={fsSos.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                        >
                          <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {tx(lang, 'VOIR POSITION GPS', 'TALA ESIKA GPS', 'VIEW GPS LOCATION', 'TAZAMA ENEO GPS')}
                        </a>
                      )}
                      {fsSos.reporterPhone && (
                        <a
                          href={`tel:${fsSos.reporterPhone.replace(/[^\d+]/g, '')}`}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {siteTr.btn_call.toUpperCase()}
                        </a>
                      )}
                      {fsSos.reporterPhone && (
                        <a
                          href={buildWhatsAppLink(`Urgence NAYOPRO: nous avons reçu votre alerte SOS à ${fsSos.commune}.`, fsSos.reporterPhone)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                        >
                          WHATSAPP
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void updateAlerteSosStatusOnline(fsSos.id, 'PRIS EN CHARGE')
                            .then(() => {
                              notifySuccess(tx(lang, `SOS pris en charge · Firebase - ${formatHeureCongo()}`, `SOS ezwami · Firebase - ${formatHeureCongo()}`, `SOS handled · Firebase - ${formatHeureCongo()}`, `SOS inashughulikiwa - ${formatHeureCongo()}`));
                              return loadFirestoreAdminData(false);
                            })
                            .catch((err) => notifyError(err, tx(lang, 'Erreur mise à jour SOS.', 'Libunga na kobongisa SOS.', 'SOS update error.', 'Hitilafu ya kusasisha SOS.')))
                        }
                        className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#071A3E] font-extrabold"
                      >
                        {tx(lang, 'PRENDRE EN CHARGE', 'ZWA LISUNGI', 'HANDLE', 'SHUGHULIKIA')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void updateAlerteSosStatusOnline(fsSos.id, 'RÉSOLU')
                            .then(() => {
                              notifySuccess(tx(lang, `SOS marqué Résolu · Firebase - ${formatHeureCongo()}`, `SOS esili · Firebase - ${formatHeureCongo()}`, `SOS marked Resolved · Firebase - ${formatHeureCongo()}`, `SOS imetatuliwa - ${formatHeureCongo()}`));
                              return loadFirestoreAdminData(false);
                            })
                            .catch((err) => notifyError(err, tx(lang, 'Erreur mise à jour SOS.', 'Libunga na kobongisa SOS.', 'SOS update error.', 'Hitilafu ya kusasisha SOS.')))
                        }
                        className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                      >
                        {tx(lang, 'MARQUER RÉSOLU', 'KOMA ESILI', 'MARK RESOLVED', 'WEKA IMETATULIWA')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!data.sosAlerts || data.sosAlerts.length === 0 ? (
              firestoreSosAlerts.length === 0 && <p className="text-xs text-slate-500">{tx(lang, 'Aucune alerte SOS déclenchée.', 'Bikelelo ya SOS ezali te.', 'No SOS alerts triggered.', 'Hakuna arifa za SOS.')}</p>
            ) : (
              <div className="space-y-3">
                {data.sosAlerts.map((sos) => (
                  <div key={sos.id} className="rounded-2xl border border-red-200 bg-red-50/60 p-4 text-xs space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-extrabold text-red-950">
                        <span className="px-2 py-0.5 rounded bg-red-700 text-white font-mono-num mr-2">
                          {sos.sosNumber}
                        </span>
                        {sos.userName} ({sos.userMatricule}) · {sos.userPhone}
                      </span>
                      <span className="px-2 py-0.5 rounded font-extrabold bg-white border border-red-200 text-red-800">
                        {sos.status}
                      </span>
                    </div>
                    <p className="font-semibold text-red-950">{tx(lang, 'Motif', 'Ntina', 'Reason', 'Sababu')} : {sos.reason}</p>
                    <p className="text-slate-700">
                      {tx(lang, 'Adresse', 'Adresi', 'Address', 'Anwani')} : {sos.province} · {sos.commune}
                      {sos.quartier ? ` · Q/${sos.quartier}` : ''}
                      {sos.avenue ? ` · Av. ${sos.avenue}` : ''}
                      {sos.parcelNumber ? ` · N° ${sos.parcelNumber}` : ''}
                    </p>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setSosMapModal(sos)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'VOIR SUR LA CARTE', 'TALA NA KARTE', 'VIEW ON MAP', 'TAZAMA KWENYE RAMANI')}
                      </button>
                      <a
                        href={`tel:${sos.userPhone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-900 text-white font-bold"
                      >
                        <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {siteTr.btn_call.toUpperCase()}
                      </a>
                      <a
                        href={buildWhatsAppLink(`Urgence NAYOPRO ${sos.sosNumber}: nous intervenons.`, sos.userPhone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold"
                      >
                        WHATSAPP
                      </a>
                      <button
                        type="button"
                        onClick={() => void api.adminUpdateSosStatus(sos.id, 'RÉSOLU').then(() => loadOverview())}
                        className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                      >
                        {tx(lang, 'MARQUER RÉSOLU', 'KOMA ESILI', 'MARK RESOLVED', 'WEKA IMETATULIWA')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 2. CONVERSATIONS & SIGNALEMENTS */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Conversations Surveillées', 'Masolo Ezali Kotalama', 'Monitored Conversations', 'Mazungumzo Yanayofuatiliwa')} ({filteredConversations.length})
                </h3>
                <div className="flex gap-1 text-[11px]">
                  {(['all', 'suspect', 'reported'] as const).map((cf) => (
                    <button
                      key={cf}
                      type="button"
                      onClick={() => setConvFilter(cf)}
                      className={`px-2.5 py-1 rounded-lg font-bold ${
                        convFilter === cf ? 'bg-[#071A3E] text-white' : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {cf === 'all' ? tx(lang, 'Toutes', 'Nyonso', 'All', 'Zote') : cf === 'suspect' ? tx(lang, 'Mots suspects', 'Maloba ya mabe', 'Suspect words', 'Maneno ya shaka') : tx(lang, 'Signalées', 'Efundami', 'Reported', 'Yameripotiwa')}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {filteredConversations.map((conv) => (
                  <div key={conv.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1.5">
                    <p className="font-bold text-[#071A3E]">
                      {conv.clientName} ({conv.clientMatricule}) ↔ {conv.partnerName} ({conv.partnerMatricule})
                    </p>
                    <p className="text-slate-500">{conv.subject}</p>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConversationModal(conv)}
                        className="px-2.5 py-1 rounded bg-[#071A3E] text-white font-bold"
                      >
                        {tx(lang, 'Lire Messages', 'Tanga Sango', 'Read Messages', 'Soma Ujumbe')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBlockUser(conv.partnerUserId, 'BLOCK', tx(lang, 'Sécurité conversation', 'Bobateli ya masolo', 'Conversation security', 'Usalama wa mazungumzo'))}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'Bloquer', 'Kanga', 'Block', 'Zuia')} {conv.partnerMatricule}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Signalements Clients', 'Bafundi ya Ba Clients', 'Client Reports', 'Ripoti za Wateja')} ({data.reports.length})
              </h3>
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {data.reports.map((rep) => (
                  <div key={rep.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                    <div className="flex justify-between">
                      <strong>{rep.reportedUserName || rep.providerName}</strong>
                      <span className={rep.status === 'Ouvert' ? 'text-red-600 font-bold' : 'text-emerald-700 font-bold'}>
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-slate-600">{rep.reason}</p>
                    {rep.status === 'Ouvert' && (
                      <button
                        type="button"
                        onClick={() => void api.adminResolveReport(rep.id, false).then(() => loadOverview())}
                        className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                      >
                        {tx(lang, 'Marquer Résolu', 'Koma Esili', 'Mark Resolved', 'Weka Imetatuliwa')}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* 3. TRAÇABILITÉ INALTÉRABLE + DOSSIER COMPLET POLICE/JUSTICE */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, 'Journal de Traçabilité Inaltérable', 'Buku ya Bolandi ya Solo', 'Immutable Audit Log', 'Kumbukumbu ya Ukaguzi')} ({data.traceabilityJournal?.length || 0})
              </h3>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={runningCleanup}
                  onClick={() => {
                    setRunningCleanup(true);
                    void api
                      .adminRunInactivityCleanup()
                      .then((r) => {
                        setActionNotice(tx(lang, `Nettoyage inactivité: ${r.result.warned} avertis, ${r.result.cleaned} nettoyés.`, `Bopeto ya bozangi mosala: ${r.result.warned} bakebisami, ${r.result.cleaned} balongwami.`, `Inactivity cleanup: ${r.result.warned} warned, ${r.result.cleaned} cleaned.`, `Usafishaji: ${r.result.warned} wameonywa, ${r.result.cleaned} wamesafishwa.`));
                        loadOverview();
                      })
                      .finally(() => setRunningCleanup(false));
                  }}
                  className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-950 text-xs font-extrabold"
                >
                  {runningCleanup ? '...' : tx(lang, 'Vérifier Inactivité', 'Tala Bozangi Mosala', 'Check Inactivity', 'Kagua Kutofanya Kazi')}
                </button>
                <button
                  type="button"
                  disabled={downloadingTrace || isLocked('dl-trace')}
                  onClick={() =>
                    void runLocked(
                      'dl-trace',
                      async () => {
                        setDownloadingTrace(true);
                        try {
                          await api.adminDownloadTraceabilityHtml();
                        } finally {
                          setDownloadingTrace(false);
                        }
                      },
                      { minSpinnerMs: 280 }
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <BusyLabel
                    busy={downloadingTrace || isLocked('dl-trace')}
                    label={tx(lang, 'TÉLÉCHARGER LE DOSSIER COMPLET', 'KITISA DOSSIER MOBIMBA', 'DOWNLOAD FULL AUDIT FILE', 'PAKUA FAILI KAMILI')}
                    loadingText={tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...')}
                    icon={<Download className="w-4 h-4" />}
                  />
                </button>
              </div>
            </div>
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {(data.traceabilityJournal || []).map((entry) => (
                <div key={entry.id} className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-mono-num font-bold mr-2">
                        {entry.traceNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-slate-200 font-bold mr-2">{entry.category}</span>
                      <strong>{entry.actorName}</strong>
                    </span>
                    <span className="font-mono-num text-slate-500">
                      {new Date(entry.createdAt).toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')}
                    </span>
                  </div>
                  <p className="text-slate-700 mt-1">{entry.summary}</p>
                </div>
              ))}
            </div>
          </div>

          {/* 4. SUIVI CV & OFFRES EMPLOI + APPELS NORMAUX */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Offres Emploi & Candidats CV', 'Misala & Ba Candidats CV', 'Job Offers & CV Applicants', 'Nafasi za Kazi & CV')} ({data.jobs.length} / {data.applications.length + firestoreCandidats.length} CV)
                </h3>
                <button
                  type="button"
                  onClick={() => void loadFirestoreAdminData(true)}
                  className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#FFC107] text-[11px] font-bold"
                >
                  {tx(lang, 'Charger CV Firebase', 'Zwa CV Firebase', 'Load Firebase CVs', 'Pakia CV Firebase')}
                </button>
              </div>
              {firestoreCandidats.length > 0 && (
                <div className="space-y-2 max-h-56 overflow-y-auto border-b border-slate-200 pb-3">
                  <p className="text-[11px] font-extrabold text-[#00C2A8] uppercase">
                    {tx(lang, 'Candidatures Spontanées / Firebase', 'Ba Candidatures Firebase', 'Spontaneous / Firebase Applications', 'Maombi ya Kazi Firebase')} ({firestoreCandidats.length})
                  </p>
                  {firestoreCandidats.map((cand) => (
                    <div key={cand.id} className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-3 text-xs space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          {cand.passportPhotoDataUrl && (
                            <img
                              src={cand.passportPhotoDataUrl}
                              alt={cand.fullName}
                              className="w-8 h-8 rounded-lg object-cover border border-slate-200"
                            />
                          )}
                          <div>
                            <p className="font-bold text-[#071A3E]">{cand.fullName}</p>
                            <p className="text-[11px] text-slate-600">
                              {cand.desiredTrade || cand.jobTitle} · {cand.commune} {cand.experience ? `· ${cand.experience}` : ''}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void deleteFirestoreDocAdmin(COLLECTIONS.candidats, cand.id)
                              .then(() => {
                                notifySuccess(tx(lang, `Candidature supprimée de Firebase - ${formatHeureCongo()}`, `Candidature elongwami na Firebase - ${formatHeureCongo()}`, `Application deleted from Firebase - ${formatHeureCongo()}`, `Ombi limefutwa - ${formatHeureCongo()}`));
                                return loadFirestoreAdminData(false);
                              })
                              .catch((err) => notifyError(err, tx(lang, 'Erreur suppression candidature.', 'Libunga na kolongola candidature.', 'Error deleting application.', 'Hitilafu ya kufuta ombi.')))
                          }
                          className="px-2 py-1 rounded bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                      <p className="text-[11px] font-mono-num text-slate-700">
                        {tx(lang, 'Tél', 'Tél', 'Phone', 'Simu')}: {cand.whatsapp} · Email: {cand.email}
                      </p>
                      {cand.cvDataUrl && (
                        <button
                          type="button"
                          disabled={isLocked(`dl-cv-${cand.id}`)}
                          onClick={() =>
                            void runLocked(
                              `dl-cv-${cand.id}`,
                              () => {
                                const a = document.createElement('a');
                                a.href = cand.cvDataUrl!;
                                a.download = cand.cvFileName || `CV-${cand.fullName}.pdf`;
                                document.body.appendChild(a);
                                a.click();
                                a.remove();
                              },
                              { minSpinnerMs: 280 }
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#071A3E] text-white font-bold text-[11px] disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <BusyLabel
                            busy={isLocked(`dl-cv-${cand.id}`)}
                            label={`${tx(lang, 'Télécharger CV', 'Kitisa CV', 'Download CV', 'Pakua CV')} (${cand.cvFileName || 'CV'})`}
                            loadingText={tx(lang, 'Chargement...', 'Ezali kozwa...', 'Loading...', 'Inapakia...')}
                            icon={<Download className="w-3 h-3" />}
                          />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {data.jobs.map((job) => (
                  <div key={job.id} className="rounded-xl border border-slate-200 p-3 text-xs flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#071A3E]">{job.title} ({job.status})</p>
                      <p className="text-slate-500">{job.companyName} · {job.commune}</p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => void api.adminJobAction(job.id, 'VALIDER').then(() => loadOverview())}
                        className="px-2 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                      >
                        {tx(lang, 'Valider', 'Ndima', 'Approve', 'Thibitisha')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void api.adminJobAction(job.id, 'SUSPENDRE').then(() => loadOverview())}
                        className="px-2 py-1 rounded bg-amber-100 text-amber-900 font-bold"
                      >
                        {tx(lang, 'Pause', 'Telemisa', 'Pause', 'Simamisha')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Appels Normaux Enregistrés', 'Mabenga Ekomami', 'Logged Phone Calls', 'Simu Zilizorekodiwa')} ({data.callLogs?.length || 0})
              </h3>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {(data.callLogs || []).map((cl) => (
                  <div key={cl.id} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs flex justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#071A3E]">{cl.callerName} → {cl.targetName}</p>
                      <p className="text-slate-500">{cl.service} · {cl.sourceBlock}</p>
                    </div>
                    <span className="font-mono-num text-slate-400">
                      {new Date(cl.createdAt).toLocaleTimeString(lang === 'en' ? 'en-US' : 'fr-FR')}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 9 : ASSISTANT NAYO + RAPPORT QUOTIDIEN + WHATSAPP */}
      {/* ================================================================ */}
      {menu === 'assistant' && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#071A3E] text-white rounded-2xl p-5">
            <div>
              <p className="text-xs font-extrabold text-[#00C2A8]">{tx(lang, 'Assistant NAYO & Rapport Quotidien', 'Assistant NAYO & Lapolo ya Mokolo', 'NAYO Assistant & Daily Report', 'Msaidizi NAYO & Ripoti ya Kila Siku')}</p>
              <p className="text-xs text-slate-300 mt-1">
                {data.assistantMetrics?.totalConversations || 0} {tx(lang, 'conversations', 'masolo', 'conversations', 'mazungumzo')} · {data.assistantMetrics?.helpedCount || 0} {tx(lang, 'clients aidés', 'ba clients basungami', 'clients helped', 'wateja waliosaidiwa')} · {data.waitingDemands?.length || 0} {tx(lang, 'demandes en attente', 'basɛngi bazali kozela', 'pending requests', 'maombi yanayosubiri')}
              </p>
            </div>
            <a
              href={buildWhatsAppLink(reportWhatsappSummary, settingsForm.supportWhatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-4 h-4" />
              {tx(lang, 'ENVOYER LE RAPPORT SUR MON WHATSAPP', 'TINDA LAPOLO NA WHATSAPP NA NGAI', 'SEND REPORT TO MY WHATSAPP', 'TUMA RIPOTI WHATSAPP')}
            </a>
          </div>

          <form onSubmit={(e) => void handleQueryNayoReport(e)} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Interroger Assistant NAYO', 'Tuna Assistant NAYO', 'Ask NAYO Assistant', 'Uliza Msaidizi NAYO')}</h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={reportQuestion}
                onChange={(e) => {
                  reportQuestionCustomRef.current = e.target.value.trim().length > 0;
                  setReportQuestion(e.target.value);
                }}
                className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={reportLoading}
                className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold whitespace-nowrap"
              >
                {reportLoading ? tx(lang, 'Analyse...', 'Ezali kotala...', 'Analyzing...', 'Inachambua...') : tx(lang, 'Analyser', 'Tala', 'Analyze', 'Chambua')}
              </button>
            </div>
            {dailyReport?.answerPrompt && (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs font-semibold text-[#071A3E] whitespace-pre-line">
                {dailyReport.answerPrompt}
              </div>
            )}
          </form>

          {dailyReport && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Services Manquants Demandés', 'Misala Ezangi Esɛngami', 'Missing Requested Services', 'Huduma Zisizopo Zilizoombwa')} ({dailyReport.missingServices.length})
                </h3>
                {dailyReport.missingServices.map((ms) => (
                  <div key={ms.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-2">
                    <div className="flex justify-between">
                      <strong>{ms.label}</strong>
                      <span>{ms.count} {tx(lang, 'demande(s)', 'bosɛngi', 'request(s)', 'ombi')}</span>
                    </div>
                    {ms.addedToCatalog ? (
                      <p className="text-emerald-700 font-bold">✓ {tx(lang, 'Ajouté au catalogue', 'Ebakisami na catalogue', 'Added to catalog', 'Imeongezwa')}</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        <select
                          value={selectedMissingDeptId[ms.id] || data.departments[0]?.id || 'dept-01'}
                          onChange={(e) =>
                            setSelectedMissingDeptId((prev) => ({ ...prev, [ms.id]: e.target.value }))
                          }
                          className="rounded-lg border border-slate-300 px-2 py-1 text-xs flex-1"
                        >
                          {data.departments.map((d) => (
                            <option key={d.id} value={d.id}>{d.name}</option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleMissingServiceDecision(ms.id, true)}
                          className="px-3 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold"
                        >
                          {tx(lang, 'OUI (Ajouter)', 'EE (Bakisa)', 'YES (Add)', 'NDIYO (Ongeza)')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleMissingServiceDecision(ms.id, false)}
                          className="px-3 py-1 rounded-lg bg-slate-100 text-slate-700 font-bold"
                        >
                          {tx(lang, 'NON', 'TE', 'NO', 'HAPANA')}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Demandes Clients En Attente', 'Basɛngi ya Clients Bazali Kozela', 'Pending Client Requests', 'Maombi Yanayosubiri')} ({data.waitingDemands?.length || 0})
                </h3>
                {(data.waitingDemands || []).map((dem) => (
                  <div key={dem.id} className="rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#071A3E]">{dem.service || dem.query} ({dem.status})</p>
                      <p className="text-slate-500">{dem.userName} · {dem.userPhone} · {dem.commune}</p>
                    </div>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => void api.adminUpdateDemandStatus(dem.id, 'Résolue').then(() => loadOverview())}
                        className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                      >
                        {tx(lang, 'Résolue', 'Esili', 'Resolved', 'Imetatuliwa')}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* MESSAGES CONTACT DIRECT CLIENTS */}
              <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Messages Contact Clients', 'Basango ya Contact Clients', 'Client Contact Messages', 'Ujumbe wa Mawasiliano ya Wateja')} ({(data.contactMessages || []).length})
                </h3>
                {(data.contactMessages || []).length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {tx(lang, 'Aucun message reçu depuis la page Contact pour le moment.', 'Nsango moko te ewuti na lokasa ya Contact mpo na sikoyo.', 'No messages received from the Contact page yet.', 'Hakuna ujumbe uliopokelewa kutoka ukurasa wa Mawasiliano bado.')}
                  </p>
                ) : (
                  <div className="space-y-2">
                    {(data.contactMessages || []).map((cm) => (
                      <div key={cm.id} className="rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num font-extrabold text-[#071A3E]">{cm.messageNumber}</span>
                            <span
                              className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                                cm.status === 'TRAITÉ'
                                  ? 'bg-emerald-100 text-emerald-900'
                                  : cm.status === 'LU'
                                    ? 'bg-sky-100 text-sky-900'
                                    : 'bg-amber-100 text-amber-950'
                              }`}
                            >
                              {cm.status}
                            </span>
                            <span className="font-bold text-[#071A3E]">{cm.subject}</span>
                            <span className="text-[11px] text-slate-500 font-mono-num">{formatDateTimeFr(cm.createdAt)}</span>
                          </div>
                          <p className="text-slate-800">{cm.message}</p>
                          <p className="text-slate-500">
                            {cm.name} {cm.phone ? `· ${cm.phone}` : ''} · {cm.commune}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {cm.phone && (
                            <a
                              href={buildWhatsAppLink(
                                `Bonjour ${cm.name}, suite à votre message NAYOPRO (${cm.messageNumber} — ${cm.subject}) : `,
                                cm.phone
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded bg-emerald-600 text-white font-bold"
                            >
                              WhatsApp
                            </a>
                          )}
                          {cm.status === 'NOUVEAU' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateContactMessageStatus(cm.id, 'LU').then(() => loadOverview(true))}
                              className="px-2.5 py-1 rounded bg-slate-100 text-[#071A3E] font-bold"
                            >
                              Marquer Lu
                            </button>
                          )}
                          {cm.status !== 'TRAITÉ' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateContactMessageStatus(cm.id, 'TRAITÉ').then(() => loadOverview(true))}
                              className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                            >
                              Traité
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void api.adminUpdateContactMessageStatus(cm.id, 'DELETE').then(() => loadOverview(true))}
                            className="px-2.5 py-1 rounded bg-red-50 text-red-700 font-bold"
                          >
                            Supprimer
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* DEMANDES SYNCHRONISÉES FIREBASE (COLLECTION demandes) */}
              {firestoreDemandes.length > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <h3 className="font-display font-bold text-sm text-[#071A3E]">
                    Demandes Clients Temps Réel Firebase ({firestoreDemandes.length})
                  </h3>
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {firestoreDemandes.slice(0, 40).map((fd) => (
                      <div key={fd.id} className="rounded-xl border border-slate-200 p-3 text-xs flex flex-wrap justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                              {fd.requestType}
                            </span>
                            <span className="font-bold text-[#071A3E]">
                              {fd.serviceLabel || fd.requestType} ({fd.status})
                            </span>
                            <span className="text-[11px] text-slate-500 font-mono-num">{formatDateTimeFr(fd.createdAt)}</span>
                          </div>
                          {fd.details && <p className="text-slate-700">{fd.details}</p>}
                          <p className="text-slate-500">
                            {fd.clientName} {fd.clientPhone ? `· ${fd.clientPhone}` : ''} · {fd.commune}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          {fd.status !== 'TERMINEE' && (
                            <button
                              type="button"
                              onClick={() =>
                                void updateDemandeStatusOnline(fd.id, 'TERMINEE').then(() => loadFirestoreAdminData(false))
                              }
                              className="px-2.5 py-1 rounded bg-[#00C2A8] text-[#071A3E] font-bold"
                            >
                              Terminer
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ================================================================ */}
      {/* MENU 10 : CONTRÔLE TOTAL JÉRÉMIE (A, B, C, D, E, F) + PARAMÈTRES  */}
      {/* ================================================================ */}
      {menu === 'settings' && (
        <div className="space-y-6">
          {/* A) PHOTO PRIORITAIRE (SPLASH 4 SECONDES, SANS EXPIRATION) */}
          <form
            onSubmit={handlePublishPriorityPhoto}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFC107] text-[#071A3E] text-[10.5px] font-black uppercase">
                  {tx(lang, 'A) Photo Prioritaire · Firebase settings/app', 'A) Photo ya Liboso · Firebase settings/app', 'A) Priority Photo · Firebase settings/app', 'A) Picha ya Kipaumbele · Firebase settings/app')}
                </span>
                <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                  {tx(
                    lang,
                    "Photo Prioritaire à l'ouverture (Splash 4 secondes)",
                    'Photo ya Liboso na kofungola (Splash secondes 4)',
                    'Opening Priority Photo (4-second Splash)',
                    'Picha ya Kipaumbele wakati wa kufungua (Sekunde 4)'
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    "Pas de délai ni d'expiration : elle reste active pour tous les visiteurs jusqu'à ce que vous la remplaciez.",
                    'Ezali na ntango ya kosila te : etikali kosala mpo na bapaya nyonso kino okobongola yango.',
                    'No deadline or expiration: it stays active for all visitors until you replace it.',
                    'Hakuna muda wa mwisho: inabaki kwa wageni wote hadi uibadilishe.'
                  )}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {priorityPhotoInput && (
                  <button
                    type="button"
                    onClick={() => setPriorityPhotoInput('')}
                    className="px-3 py-2 rounded-xl border border-rose-200 text-rose-700 text-xs font-bold hover:bg-rose-50"
                  >
                    {siteTr.admin_clear_btn}
                  </button>
                )}
                <button
                  type="submit"
                  disabled={savingPriorityPhoto || isLocked('admin-save-priority-photo')}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BusyLabel
                    busy={savingPriorityPhoto || isLocked('admin-save-priority-photo')}
                    label={siteTr.admin_publish_btn}
                    loadingText={siteTr.admin_publishing}
                  />
                </button>
              </div>
            </div>

            <div className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs sm:text-sm font-black">
              {MEDIA_UPLOAD_LIMIT_BANNER}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Choisir une photo (fichier)', 'Pona photo (fichier)', 'Choose a photo (file)', 'Chagua picha (faili)')}
                </label>
                <input
                  type="file"
                  accept={PHOTO_ONLY_INPUT_ACCEPT}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void fileToCompressedBannerUrl(f).then(setPriorityPhotoInput).catch((err) => notifyError(err));
                    }
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50"
                />
                <input
                  type="text"
                  value={priorityPhotoInput}
                  onChange={(e) => setPriorityPhotoInput(e.target.value)}
                  placeholder={tx(lang, 'Ou coller lien image https://...', 'To tia lien ya photo https://...', 'Or paste image URL https://...', 'Au bandika kiungo cha picha https://...')}
                  className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Titre (affiché sur le splash)', 'Titre (emonani na splash)', 'Title (shown on splash)', 'Kichwa (kwenye splash)')}
                </label>
                <input
                  type="text"
                  value={priorityTitleInput}
                  onChange={(e) => setPriorityTitleInput(e.target.value)}
                  placeholder={tx(lang, 'Ex: Offre Spéciale Kinshasa 2026', 'Ndakisa: Offre Spéciale Kinshasa 2026', 'E.g.: Kinshasa Special Offer 2026', 'Mfano: Ofa Maalum Kinshasa 2026')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Lien (optionnel : https://... ou wa.me)', 'Lien (soki olingi : https://... to wa.me)', 'Link (optional: https://... or wa.me)', 'Kiungo (hiari: https://... au wa.me)')}
                </label>
                <input
                  type="text"
                  value={priorityLinkInput}
                  onChange={(e) => setPriorityLinkInput(e.target.value)}
                  placeholder="https://wa.me/243..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                />
              </div>
            </div>

            {priorityPhotoInput && (
              <div className="flex items-center gap-4 p-3 rounded-xl bg-slate-50 border border-slate-200">
                <img
                  src={priorityPhotoInput}
                  alt={siteTr.splash_title}
                  className="w-24 h-16 rounded-lg object-cover border border-slate-300 shrink-0"
                />
                <div className="text-xs min-w-0">
                  <p className="font-bold text-[#071A3E] truncate">
                    {priorityTitleInput || siteTr.splash_title}
                  </p>
                  <p className="text-slate-500 truncate">
                    {priorityLinkInput || tx(lang, 'Aucun lien cliquable', 'Lien ezali te', 'No clickable link', 'Hakuna kiungo')}
                  </p>
                </div>
              </div>
            )}
          </form>

          {/* B) PANNEAUX PUBLICITAIRES (COLLECTION "banners") */}
          <div className="bg-white rounded-2xl border-2 border-[#00C2A8] p-6 space-y-4 shadow-sm">
            <form onSubmit={handlePublishBanner} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#00C2A8]/20 text-[#071A3E] text-[10.5px] font-black uppercase">
                    {tx(lang, 'B) Panneaux Publicitaires · Collection Firebase banners', 'B) Panneaux ya Publicité · Collection Firebase banners', 'B) Billboard Ads · Firebase collection banners', 'B) Mabango ya Matangazo · Firebase banners')}
                  </span>
                  <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                    {editingBannerId
                      ? tx(lang, 'Modifier le panneau publicitaire', 'Bongola panneau ya publicité', 'Edit billboard ad', 'Hariri bango la tangazo')
                      : tx(lang, 'Ajouter un panneau publicitaire (carrousel 5s)', 'Bakisa panneau ya publicité (carrousel 5s)', 'Add a billboard ad (5s carousel)', 'Ongeza bango la tangazo (sekunde 5)')}
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {editingBannerId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBannerId(null);
                        setBannerTitleInput('');
                        setBannerPhotoInput('');
                        setBannerWhatsappInput('');
                        setBannerDescInput('');
                      }}
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700"
                    >
                      {siteTr.admin_cancel_btn}
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={savingBanner || isLocked('admin-publish-banner')}
                    className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
                  >
                    <BusyLabel
                      busy={savingBanner || isLocked('admin-publish-banner')}
                      label={editingBannerId ? siteTr.admin_save_publish_btn : siteTr.admin_publish_btn}
                      loadingText={siteTr.admin_publishing}
                    />
                  </button>
                </div>
              </div>

              <div className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs sm:text-sm font-black">
                {MEDIA_UPLOAD_LIMIT_BANNER}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Photo du panneau *', 'Photo ya panneau *', 'Banner photo *', 'Picha ya bango *')}
                  </label>
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void fileToCompressedBannerUrl(f).then(setBannerPhotoInput).catch((err) => notifyError(err));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50"
                  />
                  <input
                    type="text"
                    required
                    value={bannerPhotoInput}
                    onChange={(e) => setBannerPhotoInput(e.target.value)}
                    placeholder={tx(lang, 'Ou coller URL photo https://...', 'To tia URL ya photo https://...', 'Or paste photo URL https://...', 'Au bandika URL ya picha https://...')}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="space-y-2">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {tx(lang, 'Titre du panneau *', 'Titre ya panneau *', 'Banner title *', 'Kichwa cha bango *')}
                    </label>
                    <input
                      type="text"
                      required
                      value={bannerTitleInput}
                      onChange={(e) => setBannerTitleInput(e.target.value)}
                      placeholder={tx(lang, 'Ex: Promotion Matériaux Gombe -20%', 'Ndakisa: Promotion Bisaleli Gombe -20%', 'E.g.: Gombe Materials Promo -20%', 'Mfano: Punguzo la Vifaa Gombe -20%')}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      {tx(lang, 'Bouton WhatsApp (numéro ou lien wa.me)', 'Bouton WhatsApp (nimero to lien wa.me)', 'WhatsApp button (number or wa.me link)', 'Kitufe cha WhatsApp (nambari au kiungo)')}
                    </label>
                    <input
                      type="text"
                      value={bannerWhatsappInput}
                      onChange={(e) => setBannerWhatsappInput(e.target.value)}
                      placeholder="+243 821 338 794 / https://wa.me/..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>
              <div className="text-xs">
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Description (optionnelle)', 'Ndimbola (soki olingi)', 'Description (optional)', 'Maelezo (hiari)')}
                </label>
                <input
                  type="text"
                  value={bannerDescInput}
                  onChange={(e) => setBannerDescInput(e.target.value)}
                  placeholder={tx(lang, 'Courte description affichée sous le titre...', 'Ndimbola ya mokuse na nse ya titre...', 'Short description shown below title...', 'Maelezo mafupi chini ya kichwa...')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
            </form>

            {bannersList.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {bannersList.map((b) => (
                  <div key={b.id} className="rounded-xl border border-slate-200 p-3 flex items-center gap-3 text-xs">
                    <img
                      src={b.photoUrl}
                      alt={b.title}
                      className="w-20 h-14 rounded-lg object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-[#071A3E] truncate">{b.title}</p>
                      <p className="text-[11px] text-slate-500 truncate">{b.whatsappLink || 'WhatsApp NAYOPRO'}</p>
                      <div className="flex gap-2 mt-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingBannerId(b.id);
                            setBannerTitleInput(b.title);
                            setBannerPhotoInput(b.photoUrl);
                            setBannerWhatsappInput(b.whatsappLink || '');
                            setBannerDescInput(b.description || '');
                          }}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold"
                        >
                          {siteTr.admin_change_btn}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteBanner(b)}
                          className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold"
                        >
                          {siteTr.admin_delete_btn}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* C) PARTENAIRES (COLLECTION "partners") */}
          <div className="bg-white rounded-2xl border-2 border-[#FFC107] p-6 space-y-4 shadow-sm">
            <form onSubmit={handlePublishSecCPartner} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FFC107]/30 text-[#071A3E] text-[10.5px] font-black uppercase">
                    {tx(lang, 'C) Partenaires · Collection Firebase partners', 'C) Baninga · Collection Firebase partners', 'C) Partners · Firebase collection partners', 'C) Washirika · Firebase partners')}
                  </span>
                  <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                    {tx(
                      lang,
                      'Nos partenaires de confiance (bandeau défilant)',
                      'Baninga na biso ya motema (bandeau oyo ezali koleka)',
                      'Our Trusted Partners (scrolling banner)',
                      'Washirika Wetu Wanaoaminika (bango linalotembea)'
                    )}
                  </h2>
                </div>
                <button
                  type="submit"
                  disabled={savingSecCPartner || isLocked('admin-publish-sec-c-partner')}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
                >
                  <BusyLabel
                    busy={savingSecCPartner || isLocked('admin-publish-sec-c-partner')}
                    label={siteTr.admin_publish_btn}
                    loadingText={siteTr.admin_publishing}
                  />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Nom du partenaire *', 'Kombo ya moninga *', 'Partner name *', 'Jina la mshirika *')}
                  </label>
                  <input
                    type="text"
                    required
                    value={secCPartnerName}
                    onChange={(e) => setSecCPartnerName(e.target.value)}
                    placeholder={tx(lang, 'Ex: Vodacom, Equity BCDC...', 'Ndakisa: Vodacom, Equity BCDC...', 'E.g.: Vodacom, Equity BCDC...', 'Mfano: Vodacom, Equity BCDC...')}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'Logo (fichier ou URL)', 'Logo (fichier to URL)', 'Logo (file or URL)', 'Nembo (faili au URL)')}
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        void fileToCompressedBannerUrl(f, 200_000).then(setSecCPartnerLogo).catch((err) => notifyError(err));
                      }
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-slate-50"
                  />
                  <input
                    type="text"
                    value={secCPartnerLogo}
                    onChange={(e) => setSecCPartnerLogo(e.target.value)}
                    placeholder={tx(lang, 'Ou URL logo https://...', 'To URL ya logo https://...', 'Or logo URL https://...', 'Au URL ya nembo https://...')}
                    className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    {tx(lang, 'WhatsApp ou Site web', 'WhatsApp to Site web', 'WhatsApp or Website', 'WhatsApp au Tovuti')}
                  </label>
                  <input
                    type="text"
                    value={secCPartnerWhatsapp}
                    onChange={(e) => setSecCPartnerWhatsapp(e.target.value)}
                    placeholder="+243... / https://..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-xs"
                  />
                </div>
              </div>
            </form>

            {partnersFirestoreList.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-100">
                {partnersFirestoreList.map((p) => (
                  <div key={p.id} className="rounded-xl border border-slate-200 p-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      {p.logoDataUrl ? (
                        <img src={p.logoDataUrl} alt={p.name} className="w-8 h-8 rounded-lg object-contain border border-slate-200 shrink-0" />
                      ) : (
                        <div className="w-8 h-8 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-xs flex items-center justify-center shrink-0">
                          {p.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <span className="font-bold text-[#071A3E] truncate">{p.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteSecCPartner(p)}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold shrink-0"
                    >
                      {siteTr.admin_delete_btn}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* D & E) FILTRE PRIX + TAUX DE CHANGE (settings/app) */}
          <form
            onSubmit={handleSaveAppSettings}
            className="bg-white rounded-2xl border-2 border-[#1490A8] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#1490A8]/15 text-[#071A3E] text-[10.5px] font-black uppercase">
                  {tx(lang, 'D) Filtre & E) Taux · Firebase settings/app', 'D) Filtre & E) Taux · Firebase settings/app', 'D) Filter & E) Rates · Firebase settings/app', 'D) Kichujio & E) Viwango · Firebase settings/app')}
                </span>
                <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                  {tx(
                    lang,
                    'Bouton Filtre Prix & Taux de Change Fixe (USD / EUR)',
                    'Bouton ya Filtre ya Talo & Taux ya Mbongo (USD / EUR)',
                    'Price Filter Button & Fixed Exchange Rates (USD / EUR)',
                    'Kitufe cha Kichujio cha Bei & Viwango vya Kubadilisha (USD / EUR)'
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'Tous les prix sont stockés en CDF dans Firebase. Les prix en $ et € sont recalculés automatiquement partout dès publication.',
                    'Batali nyonso ebombami na CDF na Firebase. Batali na $ mpe € ekobongwana yango moko bisika nyonso.',
                    'All prices are stored in CDF in Firebase. Prices in $ and € are automatically recalculated everywhere upon publishing.',
                    'Bei zote zimehifadhiwa kwa CDF kwenye Firebase. Bei za $ na € hukokotolewa kiotomatiki kote.'
                  )}
                </p>
              </div>
              <button
                type="submit"
                disabled={savingAppSettings || isLocked('admin-save-app-settings')}
                className="px-5 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={savingAppSettings || isLocked('admin-save-app-settings')}
                  label={siteTr.admin_publish_btn}
                  loadingText={siteTr.admin_publishing}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Montant Filtre Prix (CDF)', 'Motango ya Filtre ya Talo (CDF)', 'Price Filter Amount (CDF)', 'Kiasi cha Kichujio cha Bei (CDF)')}
                </label>
                <input
                  type="number"
                  min={500}
                  step={500}
                  required
                  value={maxPriceFilterInput}
                  onChange={(e) => setMaxPriceFilterInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-num font-bold"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {tx(lang, 'Bouton affiché :', 'Bouton emonani :', 'Button displayed:', 'Kitufe kinachoonyeshwa:')}{' '}
                  <strong>{siteTr.filter_under_prefix} {formatSpaced(Number(maxPriceFilterInput) || 15000)} CDF</strong>
                </p>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Taux USD (1 $ = CDF)', 'Taux USD (1 $ = CDF)', 'USD Rate (1 $ = CDF)', 'Kiwango cha USD (1 $ = CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-num font-bold"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {tx(lang, 'Formule : Prix CDF /', 'Formule : Talo CDF /', 'Formula: Price CDF /', 'Kanuni: Bei CDF /')} {Number(usdRateInput) || 2300}
                </p>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Taux EUR (1 € = CDF)', 'Taux EUR (1 € = CDF)', 'EUR Rate (1 € = CDF)', 'Kiwango cha EUR (1 € = CDF)')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={eurRateInput}
                  onChange={(e) => setEurRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono-num font-bold"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {tx(lang, 'Formule : Prix CDF /', 'Formule : Talo CDF /', 'Formula: Price CDF /', 'Kanuni: Bei CDF /')} {Number(eurRateInput) || 2650}
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span>
                {tx(lang, 'Aperçu prix', 'Ndakisa ya talo', 'Price preview', 'Mfano wa bei')} <strong>150 000 CDF</strong> ({tx(lang, 'ex. profil Cédric', 'ndakisa profil ya Cédric', 'e.g. Cédric profile', 'mf. wasifu wa Cédric')}) :
              </span>
              <span className="font-mono-num font-extrabold text-[#071A3E]">
                150 000 CDF / {Math.max(1, Math.round(150000 / Math.max(1, Number(usdRateInput) || 2300)))} $ / {Math.max(1, Math.round(150000 / Math.max(1, Number(eurRateInput) || 2650)))} €
              </span>
            </div>
          </form>

          {/* F) LANGUES DU SITE (settings/app : defaultLanguage & enabledLanguages) */}
          <form
            onSubmit={handleSaveLanguageSettings}
            className="bg-white rounded-2xl border-2 border-[#071A3E] p-6 space-y-4 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#071A3E] text-[#FFC107] text-[10.5px] font-black uppercase">
                  {siteTr.admin_lang_section_badge}
                </span>
                <h2 className="font-display font-bold text-lg text-[#071A3E] mt-1">
                  {siteTr.admin_lang_section_title}
                </h2>
                <p className="text-xs text-slate-500">
                  {siteTr.admin_lang_section_desc}
                </p>
              </div>
              <button
                type="submit"
                disabled={savingLanguageSettings || isLocked('admin-save-lang-settings')}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                <BusyLabel
                  busy={savingLanguageSettings || isLocked('admin-save-lang-settings')}
                  label={siteTr.admin_lang_publish_btn}
                  loadingText={siteTr.admin_lang_publishing}
                />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <label className="block font-bold text-[#071A3E]">
                  {siteTr.admin_lang_default_label}
                </label>
                <div className="flex flex-wrap gap-2">
                  {SITE_LANGUAGES.map((opt) => {
                    const isEnabled = enabledLanguagesInput.includes(opt.code);
                    const isDefault = defaultLanguageInput === opt.code;
                    return (
                      <button
                        key={opt.code}
                        type="button"
                        disabled={!isEnabled}
                        onClick={() => setDefaultLanguageInput(opt.code)}
                        className={`px-3.5 py-2 rounded-xl font-extrabold inline-flex items-center gap-1.5 border transition-colors ${
                          isDefault
                            ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                            : isEnabled
                              ? 'bg-white text-slate-700 border-slate-300 hover:border-[#00C2A8]'
                              : 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                        }`}
                      >
                        <span aria-hidden="true">{opt.flag}</span>
                        <span>{opt.short} · {opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <label className="block font-bold text-[#071A3E]">
                  {siteTr.admin_lang_enabled_label}
                </label>
                <div className="flex flex-wrap gap-3">
                  {SITE_LANGUAGES.map((opt) => {
                    const checked = enabledLanguagesInput.includes(opt.code);
                    return (
                      <label
                        key={opt.code}
                        className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border cursor-pointer font-bold transition-colors ${
                          checked
                            ? 'bg-emerald-50 border-emerald-300 text-[#071A3E]'
                            : 'bg-white border-slate-200 text-slate-500'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const nextChecked = e.target.checked;
                            if (!nextChecked) {
                              if (enabledLanguagesInput.length <= 1) {
                                setActionNotice(siteTr.admin_lang_min_one_error);
                                return;
                              }
                              const nextList = enabledLanguagesInput.filter((c) => c !== opt.code);
                              setEnabledLanguagesInput(nextList);
                              if (defaultLanguageInput === opt.code) {
                                setDefaultLanguageInput(nextList[0]);
                              }
                            } else {
                              setEnabledLanguagesInput((prev) =>
                                prev.includes(opt.code) ? prev : [...prev, opt.code]
                              );
                            }
                          }}
                          className="accent-[#00C2A8]"
                        />
                        <span aria-hidden="true">{opt.flag}</span>
                        <span>{opt.label} ({opt.short})</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          </form>
        </div>
      )}

      {menu === 'settings' && (
        <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-lg text-[#071A3E]">
                {tx(lang, 'Paramètres du Site NAYOPRO', 'Mabongisi ya Site NAYOPRO', 'NAYOPRO Site Settings', 'Mipangilio ya Tovuti NAYOPRO')}
              </h2>
              <p className="text-xs text-slate-500">
                {tx(lang, 'Modifiez logo, couleurs, textes accueil, WhatsApp, tarifs et modules actifs.', 'Bongola logo, ba couleurs, makomi ya accueil, WhatsApp, batali mpe ba modules.', 'Customize logo, colors, home copy, WhatsApp, pricing and active modules.', 'Badilisha nembo, rangi, maandishi, WhatsApp na bei.')}
              </p>
            </div>
            <button
              type="submit"
              disabled={savingSettings || isLocked('admin-save-settings')}
              className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
            >
              <BusyLabel
                busy={savingSettings || isLocked('admin-save-settings')}
                label={siteTr.admin_save_settings_btn}
                loadingText={tx(lang, 'Chargement...', 'Ezali kobomba...', 'Loading...', 'Inapakia...')}
              />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Nom du Site', 'Kombo ya Site', 'Site Name', 'Jina la Tovuti')}
              </label>
              <input
                type="text"
                value={settingsForm.siteName}
                onChange={(e) => setSettingsForm({ ...settingsForm, siteName: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Service Client WhatsApp / Appel', 'Service Client WhatsApp / Benga', 'Customer Service WhatsApp / Call', 'Huduma kwa Wateja WhatsApp / Simu')}
              </label>
              <input
                type="text"
                value={settingsForm.supportWhatsapp}
                onChange={(e) => setSettingsForm({ ...settingsForm, supportWhatsapp: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Logo personnalisé (Image)', 'Logo ya yo (Photo)', 'Custom Logo (Image)', 'Nembo maalum (Picha)')}
              </label>
              <label className="w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50">
                <Upload className="w-4 h-4 text-[#00C2A8]" />
                <span>
                  {settingsForm.logoDataUrl
                    ? tx(lang, 'Logo chargé ✓', 'Logo etiami ✓', 'Logo uploaded ✓', 'Nembo imepakiwa ✓')
                    : tx(lang, 'Importer un logo', 'Tia logo', 'Upload a logo', 'Pakia nembo')}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) =>
                    readFileAsDataUrl(e.target.files?.[0] || null, 1_500_000, (url) =>
                      setSettingsForm({ ...settingsForm, logoDataUrl: url })
                    )
                  }
                />
              </label>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Couleur Principale (Header/Hero)', 'Langi ya Liboso (Header/Hero)', 'Primary Color (Header/Hero)', 'Rangi Kuu (Header/Hero)')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settingsForm.primaryColor}
                  onChange={(e) => setSettingsForm({ ...settingsForm, primaryColor: e.target.value })}
                  className="w-12 h-10 rounded border border-slate-300"
                />
                <input
                  type="text"
                  value={settingsForm.primaryColor}
                  onChange={(e) => setSettingsForm({ ...settingsForm, primaryColor: e.target.value })}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Couleur Accent (Boutons)', 'Langi ya Ba Boutons', 'Accent Color (Buttons)', 'Rangi ya Vitufe')}
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={settingsForm.accentColor}
                  onChange={(e) => setSettingsForm({ ...settingsForm, accentColor: e.target.value })}
                  className="w-12 h-10 rounded border border-slate-300"
                />
                <input
                  type="text"
                  value={settingsForm.accentColor}
                  onChange={(e) => setSettingsForm({ ...settingsForm, accentColor: e.target.value })}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Délai Inactivité Auto (jours)', 'Mikolo ya Pause Auto (mikolo)', 'Auto Inactivity Delay (days)', 'Muda wa Kusimamisha (siku)')}
              </label>
              <input
                type="number"
                min={7}
                value={settingsForm.inactivityDays}
                onChange={(e) => setSettingsForm({ ...settingsForm, inactivityDays: Number(e.target.value) || 60 })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Grand Titre Accueil (FR)', 'Titre Monene ya Accueil (FR)', 'Home Hero Title (FR)', 'Kichwa Kikuu (FR)')}
              </label>
              <input
                type="text"
                value={settingsForm.heroTitle}
                onChange={(e) => setSettingsForm({ ...settingsForm, heroTitle: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Sous-titre Accueil (FR)', 'Titre ya Mibale ya Accueil (FR)', 'Home Subtitle (FR)', 'Kichwa Kidogo (FR)')}
              </label>
              <input
                type="text"
                value={settingsForm.heroSubtitle}
                onChange={(e) => setSettingsForm({ ...settingsForm, heroSubtitle: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="p-4 bg-[#F5F5F5] rounded-2xl border border-slate-200 space-y-3">
            <h3 className="font-display font-bold text-sm text-[#111111]">
              {tx(lang, 'Gestion Promo', 'Bokambi Promo', 'Promo Management', 'Usimamizi wa Ofa')}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Texte / % de Réduction', 'Makomi / % ya Réduction', 'Discount Text / %', 'Maandishi ya Punguzo / %')}
                </label>
                <input
                  type="text"
                  value={settingsForm.promoDiscountText || 'Recevez 50% de réduction sur vos 3 premières demandes - Promotion 1 mois'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, promoDiscountText: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Durée (ex: 1 mois)', 'Ntango (ndakisa: sanza 1)', 'Duration (e.g. 1 month)', 'Muda (mf: mwezi 1)')}
                </label>
                <input
                  type="text"
                  value={settingsForm.promoDuration || '1 mois'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, promoDuration: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                />
              </div>
            </div>
            <div>
              <label className="inline-flex items-center gap-2 cursor-pointer font-bold text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={settingsForm.promoStatus !== 'EN PAUSE'}
                  onChange={(e) => setSettingsForm({ ...settingsForm, promoStatus: e.target.checked ? 'ACTIF' : 'EN PAUSE' })}
                  className="accent-[#1490A8]"
                />
                {tx(lang, 'Promo Active (décocher pour mettre en Pause)', 'Promo Ezali Kosala (longola mpo na Pause)', 'Promo Active (uncheck to pause)', 'Ofa Hai (ondoa alama kusimamisha)')}
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Tarif 1 Semaine (CDF)', 'Talo Poso 1 (CDF)', '1-Week Rate (CDF)', 'Bei Wiki 1 (CDF)')}
              </label>
              <input
                type="number"
                min={1000}
                value={settingsForm.price1WeekCdf}
                onChange={(e) => setSettingsForm({ ...settingsForm, price1WeekCdf: Number(e.target.value) || 7500 })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Tarif 1 Mois (CDF)', 'Talo Sanza 1 (CDF)', '1-Month Rate (CDF)', 'Bei Mwezi 1 (CDF)')}
              </label>
              <input
                type="number"
                min={1000}
                value={settingsForm.price1MonthCdf}
                onChange={(e) => setSettingsForm({ ...settingsForm, price1MonthCdf: Number(e.target.value) || 20000 })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Tarif 3 Mois (CDF)', 'Talo Sanza 3 (CDF)', '3-Month Rate (CDF)', 'Bei Miezi 3 (CDF)')}
              </label>
              <input
                type="number"
                min={1000}
                value={settingsForm.price3MonthsCdf}
                onChange={(e) => setSettingsForm({ ...settingsForm, price3MonthsCdf: Number(e.target.value) || 50000 })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 pt-1 text-xs font-bold text-[#071A3E]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.mapEnabled}
                onChange={(e) => setSettingsForm({ ...settingsForm, mapEnabled: e.target.checked })}
                className="accent-[#00C2A8]"
              />
              {tx(lang, 'Carte Interactive GPS activée sur le site', 'Karte GPS efungwami na site', 'Interactive GPS Map enabled on site', 'Ramani ya GPS imewashwa')}
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={settingsForm.sosEnabled}
                onChange={(e) => setSettingsForm({ ...settingsForm, sosEnabled: e.target.checked })}
                className="accent-[#00C2A8]"
              />
              {tx(lang, 'Bouton SOS Urgence activé sur le site', 'Bouton SOS ya Mbangu efungwami na site', 'Emergency SOS Button enabled on site', 'Kitufe cha SOS kimewashwa')}
            </label>
          </div>
        </form>
      )}

      {menu === 'settings' && (
        <form onSubmit={handleSaveCredentialsSubmit} className="bg-white rounded-2xl border-2 border-[#071A3E] p-6 space-y-4 shadow-sm text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#00C2A8]" />
                Identifiants Fondateur (Numéro WhatsApp du Fondateur + Mot de passe Admin fort)
              </h3>
              <p className="text-slate-500 mt-0.5">
                Numéro WhatsApp Fondateur actuel :{' '}
                <strong className="font-mono-num text-[#071A3E]">
                  {data.adminPhone || 'Configuré'}
                </strong>{' '}
                · Session sécurisée : expiration après 1h d&apos;inactivité
              </p>
            </div>
            <button
              type="submit"
              disabled={savingCreds}
              className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-extrabold whitespace-nowrap"
            >
              {savingCreds ? 'Mise à jour...' : 'Mettre à jour mes Identifiants'}
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="password"
              required
              value={credCurrentPass}
              onChange={(e) => setCredCurrentPass(e.target.value)}
              placeholder="Mot de passe actuel *"
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="tel"
              value={credNewWhatsapp}
              onChange={(e) => setCredNewWhatsapp(e.target.value)}
              placeholder="Nouveau Numéro WhatsApp Fondateur"
              className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <input
              type="password"
              value={credNewPass}
              onChange={(e) => setCredNewPass(e.target.value)}
              placeholder="Nouveau Mot de passe fort (12+ car., maj, min, chiffre, symbole)"
              className="rounded-xl border border-slate-300 px-3 py-2"
            />
          </div>
        </form>
      )}

      {menu === 'settings' && (
        <div className="bg-white rounded-2xl border-2 border-[#00C2A8] p-6 space-y-4 shadow-sm text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00C2A8]" />
                {tx(
                  lang,
                  'Base Partagée Firebase Firestore & Sauvegarde Permanente NAYOPRO',
                  'Esika ya Kobomba Firebase Firestore & Sauvegarde NAYOPRO',
                  'Shared Firebase Firestore & Permanent NAYOPRO Backup',
                  'Hifadhi ya Pamoja Firebase Firestore & NAYOPRO'
                )}
              </h3>
              <p className="text-slate-600 mt-0.5">
                {tx(
                  lang,
                  'Toutes vos données (abonnés, experts, vendeurs, fournisseurs, entreprises, candidats, partenaires, campagnes, produits, demandes et alertes SOS) sont enregistrées exclusivement sur serveur et Firebase Firestore partagé.',
                  'Makambo na yo nyonso (basali, ba experts, bateki, ba entreprises, ba candidats, baninga, ba pubs, biloko, basɛngi mpe SOS) ebombami na serveur mpe Firebase Firestore.',
                  'All your data (subscribers, experts, sellers, suppliers, companies, applicants, partners, campaigns, products, requests and SOS alerts) is stored on server and shared Firebase Firestore.',
                  'Data zako zote zinahifadhiwa kwenye seva na Firebase Firestore ya pamoja.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void handleSyncAllToFirebase()}
                disabled={syncingFirestore}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold whitespace-nowrap"
              >
                <Upload className="w-4 h-4" />
                {syncingFirestore
                  ? tx(lang, 'Synchronisation...', 'Ezali kotinda...', 'Syncing...', 'Inasawazisha...')
                  : tx(lang, 'Synchroniser vers Firebase', 'Tinda na Firebase', 'Sync to Firebase', 'Sawazisha kwenye Firebase')}
              </button>
              <button
                type="button"
                onClick={() => void handleVerifyClientMode()}
                disabled={verifyingClient}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-400 text-[#071A3E] font-extrabold whitespace-nowrap"
              >
                <Eye className="w-4 h-4" />
                {verifyingClient
                  ? tx(lang, 'Vérification...', 'Ezali kotala...', 'Checking...', 'Inakagua...')
                  : tx(lang, 'Vérifier en mode Client', 'Tala lokola Client', 'Verify in Client Mode', 'Kagua kama Mteja')}
              </button>
              <button
                type="button"
                onClick={() => void handleExportAllData()}
                disabled={exportingBackup}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                {exportingBackup
                  ? tx(lang, 'Export...', 'Ezali kobimisa...', 'Exporting...', 'Inahamisha...')
                  : tx(lang, 'Exporter mes données', 'Bimisa ba données', 'Export my data', 'Hamisha data zangu')}
              </button>
              <button
                type="button"
                onClick={() => importBackupInputRef.current?.click()}
                disabled={importingBackup}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#071A3E] text-white font-extrabold whitespace-nowrap"
              >
                <Upload className="w-4 h-4 text-[#FFC107]" />
                {tx(lang, 'Importer mes données', 'Kotisa ba données', 'Import my data', 'Ingiza data zangu')}
              </button>
            </div>
          </div>
        </div>
      )}

      {menu === 'cms-public' && <AdminCmsVaultPanel initialTab="cms" />}
      {menu === 'private-vault' && <AdminCmsVaultPanel initialTab="vault" />}
      {menu === 'hierarchy-staff' && (
        <AdminStaffAndBossPanel
          initialSection="POSTES"
          ads={mergedAdminAds}
          users={data?.users || []}
          providers={data?.providers || []}
        />
      )}
      {menu === 'identity-checks' && (
        <AdminStaffAndBossPanel
          initialSection="IDENTITES"
          ads={mergedAdminAds}
          users={data?.users || []}
          providers={data?.providers || []}
        />
      )}

      {menu === 'countries' && (() => {
        const q = countrySearchQuery.trim().toLowerCase();
        const viewOnlyCount = Object.values(countryStatuses).filter((st) => st === 'VIEW_ONLY').length;
        const blockedTotalCount = Object.values(countryStatuses).filter((st) => st === 'BLOCKED_TOTAL').length;
        const authorizedCount = Math.max(0, WORLD_COUNTRIES.length - viewOnlyCount - blockedTotalCount);

        const filteredCountries = WORLD_COUNTRIES.filter((c) => {
          const st: CountryRestrictionStatus = countryStatuses[c.code.toUpperCase()] || 'AUTHORIZED';
          if (countryFilterStatus !== 'ALL' && st !== countryFilterStatus) return false;
          if (!q) return true;
          return (
            c.name.toLowerCase().includes(q) ||
            c.dialCode.toLowerCase().includes(q) ||
            c.code.toLowerCase().includes(q)
          );
        });

        const dispatchLocalCountryEvent = (nextMap: Record<string, CountryRestrictionStatus>) => {
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('nayopro_country_restrictions_updated', { detail: nextMap }));
          }
        };

        const persistAllCountryStatuses = async (nextStatuses: Record<string, CountryRestrictionStatus>) => {
          setSavingBlockedCountries(true);
          setErrorMsg(null);
          try {
            const srvRes = await api.adminUpdateCountryRestrictions({ countryStatuses: nextStatuses });
            const merged = srvRes?.countryStatuses || nextStatuses;
            setCountryStatuses(merged);
            dispatchLocalCountryEvent(merged);
            if (isFirebaseAdminSignedIn()) {
              try {
                await saveCountryRestrictionsOnline(merged, { requireGoogleAuth: true });
              } catch {
                // Server persistence succeeded; Firebase sync will retry on next Google refresh.
              }
            }
            const nextViewOnly = Object.values(merged).filter((st) => st === 'VIEW_ONLY').length;
            const nextBlocked = Object.values(merged).filter((st) => st === 'BLOCKED_TOTAL').length;
            notifySuccess(
              tx(
                lang,
                `Restrictions pays enregistrées (${nextViewOnly} Voir Seulement · ${nextBlocked} Bloqué Total).`,
                `Bokambi bikolo ebombami (${nextViewOnly} Kotala kaka · ${nextBlocked} Ekangami nyonso).`,
                `Country restrictions saved (${nextViewOnly} View Only · ${nextBlocked} Blocked Total).`
              )
            );
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Erreur sauvegarde restrictions pays.');
          } finally {
            setSavingBlockedCountries(false);
          }
        };

        const setSingleCountryStatus = async (code: string, nextStatus: CountryRestrictionStatus) => {
          const upper = code.trim().toUpperCase();
          const prevStatuses = countryStatuses;
          const nextMap: Record<string, CountryRestrictionStatus> = { ...prevStatuses };
          if (nextStatus === 'AUTHORIZED') {
            delete nextMap[upper];
          } else {
            nextMap[upper] = nextStatus;
          }
          setCountryStatuses(nextMap);
          dispatchLocalCountryEvent(nextMap);
          setUpdatingCountryCode(upper);
          setErrorMsg(null);
          try {
            const srvRes = await api.adminUpdateCountryRestrictions({ countryCode: upper, status: nextStatus });
            const merged = srvRes?.countryStatuses || nextMap;
            setCountryStatuses(merged);
            dispatchLocalCountryEvent(merged);
            if (isFirebaseAdminSignedIn()) {
              try {
                await saveCountryRestrictionsOnline(merged, { requireGoogleAuth: true });
              } catch {
                // Server persistence succeeded.
              }
            }
            const labelStatus =
              nextStatus === 'BLOCKED_TOTAL'
                ? 'BLOQUÉ TOTAL'
                : nextStatus === 'VIEW_ONLY'
                ? 'VOIR SEULEMENT'
                : 'AUTORISÉ';
            notifySuccess(`${upper} → ${labelStatus}`);
          } catch (err) {
            setCountryStatuses(prevStatuses);
            dispatchLocalCountryEvent(prevStatuses);
            setErrorMsg(err instanceof Error ? err.message : 'Erreur mise à jour du pays.');
          } finally {
            setUpdatingCountryCode(null);
          }
        };

        return (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                    {tx(lang, 'Contrôle d’accès par IP · 2 niveaux de blocage', 'Bokonzi na IP · Bitabe 2 ya kokanga', 'IP Access Control · 2 Blocking Levels')}
                  </p>
                  <h2 className="font-display font-extrabold text-xl text-[#071A3E] flex items-center gap-2">
                    <Globe className="w-5 h-5 text-[#00C2A8]" />
                    <span>{tx(lang, 'BLOQUER / DÉBLOQUER UN PAYS', 'KANGA / FUNGOLA EKOLO', 'BLOCK / UNBLOCK A COUNTRY')}</span>
                  </h2>
                  <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                    {tx(
                      lang,
                      'Détection automatique par IP / connexion avant le choix du pays. Choisissez pour chaque pays : AUTORISÉ (normal), VOIR SEULEMENT (navigation sans inscription/commande/achat/message) ou BLOQUÉ TOTAL (aucun accès au site). Seul le Boss peut modifier.',
                      'IP ekoyebana liboso ya kopona ekolo. Pona mpo na ekolo nyonso: AUTORISÉ, VOIR SEULEMENT, to BLOQUÉ TOTAL.',
                      'Detected automatically by IP/connection before country selection. Choose per country: AUTHORIZED, VIEW ONLY (browse without signup/order/buy/message), or BLOCKED TOTAL (no access). Boss only.'
                    )}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 font-mono-num">
                    ✅ {authorizedCount}
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-800 font-mono-num">
                    👁️ {viewOnlyCount}
                  </span>
                  <span className="px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-xs font-extrabold text-red-800 font-mono-num">
                    🚫 {blockedTotalCount}
                  </span>
                  <button
                    type="button"
                    disabled={savingBlockedCountries}
                    onClick={() => void persistAllCountryStatuses(countryStatuses)}
                    className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold hover:bg-[#0A2A5E] disabled:opacity-60"
                  >
                    {savingBlockedCountries
                      ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...')
                      : tx(lang, 'ENREGISTRER TOUT', 'BOMBA NYONSO', 'SAVE ALL')}
                  </button>
                </div>
              </div>

              <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={countrySearchQuery}
                    onChange={(e) => setCountrySearchQuery(e.target.value)}
                    placeholder={tx(lang, 'Rechercher un pays ou indicatif (+243, Cameroun, France, +1...)...', 'Luka ekolo to nimero (+243, France...)...', 'Search country or dialing code (+243, France, +1...)...')}
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'ALL', label: `Tous (${WORLD_COUNTRIES.length})` },
                      { id: 'AUTHORIZED', label: `✅ Autorisés (${authorizedCount})` },
                      { id: 'VIEW_ONLY', label: `👁️ Voir Seulement (${viewOnlyCount})` },
                      { id: 'BLOCKED_TOTAL', label: `🚫 Bloqués Total (${blockedTotalCount})` },
                    ] as const
                  ).map((flt) => (
                    <button
                      key={flt.id}
                      type="button"
                      onClick={() => setCountryFilterStatus(flt.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors ${
                        countryFilterStatus === flt.id
                          ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {flt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 max-h-[580px] overflow-y-auto pr-1">
                {filteredCountries.length === 0 ? (
                  <p className="col-span-full text-center text-sm text-slate-500 py-8">
                    {tx(lang, 'Aucun pays trouvé.', 'Ekolo moko te emonani.', 'No country found.')}
                  </p>
                ) : (
                  filteredCountries.map((country) => {
                    const status: CountryRestrictionStatus = countryStatuses[country.code.toUpperCase()] || 'AUTHORIZED';
                    const isBusy = updatingCountryCode === country.code.toUpperCase() || savingBlockedCountries;
                    return (
                      <div
                        key={country.code}
                        className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-xl border transition-colors ${
                          status === 'BLOCKED_TOTAL'
                            ? 'bg-red-50 border-red-300'
                            : status === 'VIEW_ONLY'
                            ? 'bg-amber-50 border-amber-300'
                            : 'bg-slate-50/70 border-slate-200 hover:border-[#00C2A8]'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2.5">
                          <span className="text-xl shrink-0" aria-hidden="true">{country.flag}</span>
                          <div className="min-w-0">
                            <p className="text-xs font-extrabold text-[#071A3E] truncate">
                              {country.name}
                            </p>
                            <p className="text-[11px] font-mono-num text-slate-500">
                              {country.dialCode} · {country.code}
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-1.5 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void setSingleCountryStatus(country.code, 'AUTHORIZED')}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black transition-all border disabled:opacity-60 whitespace-nowrap ${
                              status === 'AUTHORIZED'
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:text-emerald-700'
                            }`}
                          >
                            ✅ AUTORISÉ
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void setSingleCountryStatus(country.code, 'VIEW_ONLY')}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black transition-all border disabled:opacity-60 whitespace-nowrap ${
                              status === 'VIEW_ONLY'
                                ? 'bg-amber-500 text-[#071A3E] border-amber-600 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400 hover:text-amber-700'
                            }`}
                          >
                            👁️ VOIR SEULEMENT
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void setSingleCountryStatus(country.code, 'BLOCKED_TOTAL')}
                            className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black transition-all border disabled:opacity-60 whitespace-nowrap ${
                              status === 'BLOCKED_TOTAL'
                                ? 'bg-red-600 text-white border-red-700 shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-red-400 hover:text-red-700'
                            }`}
                          >
                            🚫 BLOQUÉ TOTAL
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================================================ */}
      {/* SAUVEGARDES AUTOMATIQUES (DOSSIER SÉPARÉ, 30 JOURS) — BOSS ONLY */}
      {/* ================================================================ */}
      {menu === 'backups' && (
        <div className="space-y-5">
          <div className="bg-gradient-to-br from-[#071A3E] to-[#0A2A5E] text-white rounded-3xl p-5 sm:p-6 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#00C2A8]/20 text-[#00C2A8] flex items-center justify-center shrink-0">
                  <Archive className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-black text-lg sm:text-xl">
                    SAUVEGARDES AUTOMATIQUES (30 JOURS)
                  </h2>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {backupMeta?.scheduleLabel || 'Chaque jour à 03:00 (heure de Kinshasa)'} · Dossier séparé :{' '}
                    <span className="font-mono-num text-[#00C2A8] font-bold">
                      {backupMeta?.backupDirName || 'nayopro-backups-vault'}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-300 mt-1">
                    Sauvegarde complète : clients, vendeurs, prix, formules Ciel Ouvert, pays bloqués (Autorisé / Voir Seulement / Bloqué Total), langues, commandes, messages et paramètres Boss.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void refreshBackupsList()}
                  disabled={loadingBackups}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingBackups ? 'animate-spin' : ''}`} />
                  Actualiser
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateManualBackup()}
                  disabled={creatingBackup}
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00aa94] text-[#04112B] text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Archive className="w-4 h-4" />
                  {creatingBackup ? 'Création...' : 'CRÉER UNE SAUVEGARDE'}
                </button>
              </div>
            </div>
          </div>

          {backupFeedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-bold border ${
                backupFeedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {backupFeedback.text}
            </div>
          )}

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <p className="text-xs font-black text-[#071A3E]">
                Historique des sauvegardes ({backupMeta?.backups.length || 0} / {backupMeta?.retentionMax || 30} conservées)
              </p>
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                03:00 Kinshasa
              </span>
            </div>

            {loadingBackups && !backupMeta ? (
              <p className="p-6 text-xs text-slate-500 text-center">Chargement des sauvegardes...</p>
            ) : !backupMeta || backupMeta.backups.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">Aucune sauvegarde trouvée.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {backupMeta.backups.map((b) => (
                  <div
                    key={b.filename}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-black text-[#071A3E] break-all">{b.filename}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        <span className="font-semibold">{formatDateTimeFr(b.createdAt)}</span>
                        <span className="font-mono-num">{(b.sizeBytes / 1024).toFixed(1)} Ko</span>
                        <span>Type : {b.reason}</span>
                        <span>
                          {b.counts.users} comptes · {b.counts.providers} vendeurs/experts · {b.counts.blockedCountries} pays restreints
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => void handleDownloadBackupFile(b.filename)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#071A3E] text-[11px] font-black flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        TÉLÉCHARGER
                      </button>
                      {confirmRestoreFilename === b.filename ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={restoringFilename === b.filename}
                            onClick={() => void handleConfirmRestoreBackup(b.filename)}
                            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-black disabled:opacity-50"
                          >
                            {restoringFilename === b.filename ? 'Restauration...' : 'CONFIRMER RESTAURER'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreFilename(null)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-slate-600 text-[11px] font-bold"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreFilename(b.filename)}
                          className="px-3 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-[11px] font-black"
                        >
                          RESTAURER
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* ALERTES TEMPS RÉEL BOSS + BLOCAGE IP 1 CLIC + RÉCUPÉRATION 2FA   */}
      {/* ================================================================ */}
      {menu === 'boss-alerts' && (
        <div className="space-y-5">
          <div className="bg-gradient-to-br from-[#3B0A0A] via-[#071A3E] to-[#0A2A5E] text-white rounded-3xl p-5 sm:p-6 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-black text-lg sm:text-xl">
                    ALERTES BOSS EN TEMPS RÉEL
                  </h2>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Surveille automatiquement : 5 échecs mot de passe Boss, accès direct Admin non autorisé, modification interdite, connexion Boss depuis un nouveau pays/appareil, attaque coordonnée mondiale.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void refreshBossAlerts()}
                disabled={loadingBossAlerts}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingBossAlerts ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-white/10 text-xs space-y-1">
              <p className="font-bold text-[#00C2A8]">
                Canal 2FA unique (Sécurité Max) : Email · État actuel :{' '}
                <span className="text-white underline">
                  {bossAlertsData?.channels.activeChannel === 'email'
                    ? 'Email (Resend ACTIF)'
                    : 'NON CONFIGURÉ — Connexion 2FA Boss bloquée tant que Email manque'}
                </span>
              </p>
              <p className="text-[11px] text-slate-200">
                Mode Sécurité Max : aucun code n’est jamais affiché à l’écran, aucun SMS, aucun WhatsApp, aucun numéro de téléphone. Sans Email actif, la connexion Boss est bloquée.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1 text-[11px]">
              {(() => {
                const ok = Boolean(bossAlertsData?.channels.email);
                const detail = bossAlertsData?.channels.details?.email;
                return (
                  <div
                    className={`px-3.5 py-2.5 rounded-xl font-bold space-y-1 border ${
                      ok
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>Email (Canal unique — contact@nayopro.pro)</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                          ok ? 'bg-emerald-500 text-slate-950' : 'bg-amber-400 text-slate-950'
                        }`}
                      >
                        {detail?.status || (ok ? 'ACTIF' : 'NON CONFIGURÉ')}
                      </span>
                    </div>
                    {detail?.reason && (
                      <p
                        className={`text-[10px] font-normal leading-snug ${
                          ok ? 'text-emerald-100/90' : 'text-amber-100/90'
                        }`}
                      >
                        Raison : {detail.reason}
                      </p>
                    )}
                    {!ok && !detail?.reason && detail?.missingKeys && detail.missingKeys.length > 0 && (
                      <p className="text-[10px] font-normal text-amber-100/80">
                        Clés manquantes : {detail.missingKeys.join(', ')}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            {bossAlertsData?.channels.environment && (
              <div className="p-3.5 rounded-2xl bg-black/25 border border-white/15 space-y-2.5 text-[11px]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-[#00C2A8]">
                      Serveur actif : {bossAlertsData.channels.environment.envType}
                    </p>
                    <p className="text-[10px] text-slate-300 font-mono-num">
                      Projet : {bossAlertsData.channels.environment.projectName} · Service : {bossAlertsData.channels.environment.kService} · Révision : {bossAlertsData.channels.environment.kRevision}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleTestBossChannels()}
                    disabled={testingBossChannels}
                    className="px-3 py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00a993] text-[#04112B] text-xs font-black shrink-0 disabled:opacity-50"
                  >
                    {testingBossChannels ? 'Test en cours...' : "Tester l'envoi Email maintenant"}
                  </button>
                </div>

                {bossAlertsData.channels.secretsAudit && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {bossAlertsData.channels.secretsAudit.map((sec) => (
                      <div
                        key={sec.key}
                        className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-mono-num font-bold text-white truncate">{sec.key}</p>
                          <p className="text-[10px] text-slate-300 truncate">{sec.note}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-black shrink-0 ${
                            sec.valid
                              ? 'bg-emerald-500/25 text-emerald-200'
                              : sec.present
                                ? 'bg-amber-500/25 text-amber-200'
                                : 'bg-red-500/25 text-red-200'
                          }`}
                        >
                          {sec.present ? sec.masked : 'ABSENTE'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {bossAlertFeedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-bold border ${
                bossAlertFeedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {bossAlertFeedback.text}
            </div>
          )}

          {/* Réglages Email Boss (Base de données — Priorité 1, indépendante des Secrets Publish) */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0A2A5E] text-[#00C2A8] flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-base text-[#071A3E]">
                    RÉGLAGES EMAIL BOSS (BASE DE DONNÉES)
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Entrez votre clé Resend une seule fois ici. Elle est chiffrée (AES-256) dans la base de données et fonctionne sur Développement et Publié sans repasser par Publish / Secrets.
                  </p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-xl text-[11px] font-black shrink-0 ${
                  bossEmailSettings?.source === 'database'
                    ? 'bg-emerald-100 text-emerald-800'
                    : bossEmailSettings?.source === 'environment'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {bossEmailSettings?.source === 'database'
                  ? `SOURCE : BASE DE DONNÉES (${bossEmailSettings.maskedKey})`
                  : bossEmailSettings?.source === 'environment'
                    ? `SOURCE : ENV (${bossEmailSettings.maskedKey})`
                    : 'NON CONFIGURÉ'}
              </span>
            </div>

            {bossEmailFeedback && (
              <div
                className={`p-3 rounded-2xl text-xs font-bold border ${
                  bossEmailFeedback.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {bossEmailFeedback.text}
              </div>
            )}

            <form onSubmit={handleSaveBossEmailSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="boss-resend-key-input" className="block text-xs font-bold text-slate-700 mb-1">
                  RESEND_API_KEY
                </label>
                <input
                  id="boss-resend-key-input"
                  type="password"
                  value={bossEmailKeyDraft}
                  onChange={(e) => setBossEmailKeyDraft(e.target.value)}
                  placeholder={
                    bossEmailSettings?.hasKey
                      ? `Clé actuelle : ${bossEmailSettings.maskedKey} (laisser vide pour garder)`
                      : 're_...'
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 focus:border-[#0A2A5E] outline-none px-3.5 py-2.5 text-sm font-mono-num text-slate-900 bg-white"
                />
              </div>
              <div>
                <label htmlFor="boss-resend-from-input" className="block text-xs font-bold text-slate-700 mb-1">
                  RESEND_FROM_EMAIL
                </label>
                <input
                  id="boss-resend-from-input"
                  type="email"
                  value={bossEmailFromDraft}
                  onChange={(e) => setBossEmailFromDraft(e.target.value)}
                  placeholder="contact@nayopro.pro"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 focus:border-[#0A2A5E] outline-none px-3.5 py-2.5 text-sm font-semibold text-slate-900 bg-white"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={savingBossEmailSettings}
                  className="px-4 py-2.5 rounded-xl bg-[#0A2A5E] hover:bg-[#0D3678] text-white text-xs font-black disabled:opacity-50"
                >
                  {savingBossEmailSettings ? 'Enregistrement...' : 'Enregistrer en base de données'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestBossEmailSettings()}
                  disabled={testingBossEmailSettings}
                  className="px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00a993] text-[#04112B] text-xs font-black disabled:opacity-50"
                >
                  {testingBossEmailSettings ? 'Envoi test...' : 'Envoyer un Email test'}
                </button>
                {bossEmailSettings?.updatedAt && (
                  <span className="text-[11px] text-slate-500">
                    Dernière mise à jour : {formatDateTimeFr(bossEmailSettings.updatedAt)}
                  </span>
                )}
              </div>
            </form>
          </div>

          {/* Liste des alertes en temps réel */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <p className="text-xs font-black text-[#071A3E]">
                Journal des alertes ({bossAlertsData?.alerts.length || 0})
              </p>
              <span className="text-[11px] font-semibold text-slate-500">
                Strictement invisible pour les clients
              </span>
            </div>

            {loadingBossAlerts && !bossAlertsData ? (
              <p className="p-6 text-xs text-slate-500 text-center">Chargement des alertes...</p>
            ) : !bossAlertsData || bossAlertsData.alerts.length === 0 ? (
              <p className="p-6 text-xs text-emerald-700 font-semibold text-center flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Aucune alerte critique enregistrée pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {bossAlertsData.alerts.map((al) => (
                  <div
                    key={al.id}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                            al.severity === 'CRITICAL'
                              ? 'bg-red-100 text-red-700'
                              : al.severity === 'HIGH'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {al.severity}
                        </span>
                        <span className="text-xs font-black text-[#071A3E]">{al.title}</span>
                      </div>
                      <p className="text-xs text-slate-700">{al.message}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {formatDateTimeFr(al.createdAt)} · Pays : <strong>{al.country}</strong> · IP :{' '}
                        <strong>{al.ip}</strong> · Appareil : {al.device}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {al.blocked ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-[11px] font-black">
                          <Ban className="w-3.5 h-3.5" />
                          IP BLOQUÉE
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={blockingAlertIp === al.ip}
                          onClick={() => void handleBlockIpFromBossAlert(al.ip, al.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-black disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {blockingAlertIp === al.ip ? 'Blocage...' : 'BLOQUER CETTE IP'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Question secrète de récupération 2FA (Email Boss) */}
          <form
            onSubmit={handleSave2faRecovery}
            className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#0A2A5E]" />
              <h3 className="text-sm font-black text-[#071A3E]">
                Question secrète de récupération 2FA Boss (Email uniquement)
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Statut :{' '}
              <strong className={bossAlertsData?.recoveryAnswerConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                {bossAlertsData?.recoveryAnswerConfigured
                  ? 'Configurée et protégée par hachage sécurisé'
                  : 'Pas encore définie — enregistrez une réponse secrète ci-dessous'}
              </strong>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Question secrète</label>
                <input
                  type="text"
                  value={recoveryQuestionDraft}
                  onChange={(e) => setRecoveryQuestionDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nouvelle réponse secrète (seul le Boss la connaît)
                </label>
                <input
                  type="password"
                  value={recoveryAnswerDraft}
                  onChange={(e) => setRecoveryAnswerDraft(e.target.value)}
                  placeholder="Entrez votre réponse secrète"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingRecovery2fa}
              className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-xs font-black disabled:opacity-50"
            >
              {savingRecovery2fa ? 'Enregistrement...' : 'Enregistrer la question secrète 2FA'}
            </button>
          </form>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODALS (ÉDITION MEMBRE COMPLÈTE, FICHE COMPLÈTE, RESET CODE...) */}
      {/* ================================================================ */}
      {editingMember && (
        <div className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveMemberEdit}
            className="bg-white w-full max-w-2xl max-h-[92vh] rounded-3xl overflow-hidden flex flex-col border-2 border-[#071A3E] shadow-2xl text-xs"
          >
            <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-bold text-[#00C2A8] uppercase">Contrôle Total Administrateur</p>
                <h3 className="font-display font-extrabold text-base">Modifier le compte : {editingMember.name}</h3>
              </div>
              <button type="button" onClick={() => setEditingMember(null)} className="w-8 h-8 rounded-xl bg-white/10 flex items-center justify-center">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editingMember.name}
                  onChange={(e) => setEditingMember({ ...editingMember, name: e.target.value })}
                  placeholder="Nom complet / Entreprise *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="tel"
                  required
                  value={editingMember.phone}
                  onChange={(e) => setEditingMember({ ...editingMember, phone: e.target.value })}
                  placeholder="Téléphone WhatsApp *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="email"
                  value={editingMember.email}
                  onChange={(e) => setEditingMember({ ...editingMember, email: e.target.value })}
                  placeholder="Email"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editingMember.accountCategory}
                  onChange={(e) => setEditingMember({ ...editingMember, accountCategory: e.target.value as AccountCategory })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="EXPERT">EXPERT</option>
                  <option value="VENDEUR">VENDEUR</option>
                  <option value="FOURNISSEUR">FOURNISSEUR</option>
                  <option value="ENTREPRISE">ENTREPRISE</option>
                </select>
                <input
                  type="text"
                  value={editingMember.profession}
                  onChange={(e) => setEditingMember({ ...editingMember, profession: e.target.value })}
                  placeholder="Métier / Spécialité"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editingMember.departmentId}
                  onChange={(e) => setEditingMember({ ...editingMember, departmentId: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>{d.name}</option>
                  ))}
                </select>
                <select
                  value={editingMember.province}
                  onChange={(e) => setEditingMember({ ...editingMember, province: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editingMember.commune}
                  onChange={(e) => setEditingMember({ ...editingMember, commune: e.target.value })}
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editingMember.quartier}
                  onChange={(e) => setEditingMember({ ...editingMember, quartier: e.target.value })}
                  placeholder="Quartier"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editingMember.avenue}
                  onChange={(e) => setEditingMember({ ...editingMember, avenue: e.target.value })}
                  placeholder="Avenue"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  value={editingMember.priceCdf}
                  onChange={(e) => setEditingMember({ ...editingMember, priceCdf: e.target.value })}
                  placeholder="Prix CDF"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editingMember.priceLabel}
                  onChange={(e) => setEditingMember({ ...editingMember, priceLabel: e.target.value })}
                  placeholder="Tarif affiché (Ex: 25 000 CDF)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editingMember.subscriptionStatus}
                  onChange={(e) => setEditingMember({ ...editingMember, subscriptionStatus: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="ACTIF">Abonnement : ACTIF</option>
                  <option value="EN ATTENTE">Abonnement : EN ATTENTE</option>
                  <option value="INACTIF">Abonnement : INACTIF / DÉSACTIVÉ</option>
                  <option value="SUSPENDU">Abonnement : SUSPENDU</option>
                </select>
                <div className="flex items-center gap-4 px-2">
                  <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.verified}
                      onChange={(e) => setEditingMember({ ...editingMember, verified: e.target.checked })}
                    />
                    <span>Vérifié ✓</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 font-bold text-red-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={editingMember.suspended}
                      onChange={(e) => setEditingMember({ ...editingMember, suspended: e.target.checked })}
                    />
                    <span>Compte Bloqué</span>
                  </label>
                </div>
              </div>
              <textarea
                rows={2}
                value={editingMember.description}
                onChange={(e) => setEditingMember({ ...editingMember, description: e.target.value })}
                placeholder="Description / Présentation..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                  {editingMember.avatarDataUrl ? 'Changer Photo (50 Mo)' : '+ Photo (50 Mo)'}
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={memberUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadMemberMedia(e.target.files?.[0] || null, 'PHOTO');
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                  {editingMember.verificationVideoDataUrl ? 'Changer Vidéo (500 Mo)' : '+ Vidéo (500 Mo)'}
                  <input
                    type="file"
                    accept="video/*"
                    disabled={memberUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleUploadMemberMedia(e.target.files?.[0] || null, 'VIDEO');
                      e.target.value = '';
                    }}
                  />
                </label>
                {editingMember.verificationVideoDataUrl && (
                  <span className="text-emerald-700 font-bold">Vidéo prête ✓</span>
                )}
              </div>
              {(memberUploading || memberUploadProgress !== null) && (
                <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-300 space-y-1 text-[11px] font-bold text-[#071A3E]">
                  <div className="flex justify-between">
                    <span>{memberUploadLabel || 'Chargement média...'}</span>
                    <span>{memberUploadProgress ?? 0}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                    <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, memberUploadProgress ?? 0)}%` }} />
                  </div>
                </div>
              )}
            </div>
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingMember(null)} className="px-4 py-2 rounded-xl border border-slate-300 font-bold">
                Annuler
              </button>
              <button type="submit" disabled={savingMemberEdit || memberUploading} className="px-5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-50">
                {savingMemberEdit ? 'Enregistrement...' : 'Enregistrer Modifications'}
              </button>
            </div>
          </form>
        </div>
      )}

      {dossierModal && (() => {
        const m = getUserMeta(dossierModal.user);
        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
            <div className="bg-white w-full sm:max-w-3xl max-h-[92vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col border border-slate-200 shadow-2xl">
              <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-[#00C2A8]">
                    {tx(lang, 'FICHE COMPLÈTE MEMBRE', 'FISI YA MOBIMBA YA MOSANGANI', 'FULL MEMBER DOSSIER', 'JALADA KAMILI LA MWANACHAMA')} · {m.categoryLabel}
                  </p>
                  <h3 className="font-display font-extrabold text-lg">
                    {m.user.name} ({m.user.matricule || m.user.jobMatricule || '-'})
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDossierModal(null)}
                  className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 rounded-2xl p-4 border border-slate-200">
                  <div>
                    <p><strong>WhatsApp :</strong> <span className="font-mono-num">{m.user.phone}</span></p>
                    <p>
                      <strong>{tx(lang, 'Code Secret :', 'Code ya Sekele :', 'Secret Code:', 'Nambari ya Siri:')}</strong>{' '}
                      <span className="font-mono-num font-extrabold text-[#071A3E]">
                        {m.user.adminVisibleCode || tx(lang, 'Non défini', 'Eponami te', 'Not set', 'Haijawekwa')}
                      </span>
                    </p>
                    <p><strong>{tx(lang, 'Métier :', 'Mosala :', 'Trade:', 'Kazi:')}</strong> {m.metier}</p>
                  </div>
                  <div>
                    <p><strong>{tx(lang, 'Adresse :', 'Adresi :', 'Address:', 'Anwani:')}</strong> {m.province} · {m.commune} · Q/{m.quartier || '-'}</p>
                    <p><strong>{tx(lang, 'Avenue / Parcelle :', 'Balabala / Lopango :', 'Avenue / Plot:', 'Mtaa / Kiwanja:')}</strong> Av. {m.user.avenue || '-'} · N° {m.user.parcelNumber || '-'}</p>
                    <p><strong>{tx(lang, 'Statut :', 'Ezalela :', 'Status:', 'Hali:')}</strong> {m.statusLabel}</p>
                  </div>
                </div>

                {/* CONTRÔLE ABONNEMENT FONDATEUR (10 DURÉES) + PAIEMENT */}
                <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-extrabold text-[#071A3E]">
                      {tx(lang, 'CONTRÔLE ABONNEMENT FONDATEUR', 'BOKENGELI ABONNEMENT YA FONDATEUR', 'FOUNDER SUBSCRIPTION CONTROL', 'UDHIBITI WA USAJILI WA MWANZILISHI')} ({m.provider?.subscriptionStatus || m.user.jobStatus || 'CLIENT'})
                    </p>
                    <p className="text-[11px] font-mono-num text-slate-600">
                      {tx(lang, 'Conditions :', 'Mibeko :', 'Terms:', 'Masharti:')}{' '}
                      <strong>
                        {m.user.conditionsAccepted
                          ? `${tx(lang, 'OUI', 'IYO', 'YES', 'NDIYO')} (${formatDateTimeFr(m.user.conditionsAcceptedAt || m.user.createdAt)})`
                          : tx(lang, 'NON', 'TE', 'NO', 'HAPANA')}
                      </strong>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenEditMember(m.user, m.provider)}
                      className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-white font-extrabold"
                    >
                      MODIFIER LE PROFIL COMPLET
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActivationTargetUser(m.user);
                        setActivationDuration('1_MONTH');
                        setActivationStartDate(new Date().toISOString().slice(0, 10));
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                    >
                      {tx(lang, 'ACTIVER / PROLONGER (10 durées)', 'PELISA / KOBOKISA (ntango 10)', 'ACTIVATE / EXTEND (10 durations)', 'WASHA / ONGEZA MUDA (muda 10)')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaymentModalUser(m.user);
                        setPayAmountInput(String(data.subscriptionConfig.monthlyPriceCdf || 25000));
                      }}
                      className="px-3.5 py-2 rounded-xl bg-[#FFC107] text-[#071A3E] font-extrabold"
                    >
                      {tx(lang, 'VALIDER PAIEMENT', 'NDIMA LIFUTI', 'VALIDATE PAYMENT', 'THIBITISHA MALIPO')}
                    </button>
                    {m.provider && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleFounderPlanAction(m.user.id, '1_MONTH', 'DESACTIVER')}
                          className="px-3.5 py-2 rounded-xl bg-slate-200 text-slate-800 font-bold"
                        >
                          {tx(lang, 'DÉSACTIVER', 'BOMA', 'DEACTIVATE', 'ZIMA')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleVerifyProviderTier(
                              m.provider!.id,
                              !isExpertVerifiedStrict(m.provider, m.user),
                              {
                                idVerified: !isExpertVerifiedStrict(m.provider, m.user),
                                whatsappVerified: !isExpertVerifiedStrict(m.provider, m.user),
                              }
                            )
                          }
                          className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white font-extrabold"
                        >
                          {isExpertVerifiedStrict(m.provider, m.user)
                            ? tx(lang, 'Retirer Badge Vérifié', 'Longola Badge ya Botali', 'Remove Verified Badge', 'Ondoa Beji Iliyothibitishwa')
                            : tx(lang, 'VALIDER VÉRIFIÉ ✓ (Photo+ID+WA)', 'NDIMA YA BOTALI ✓ (Fɔtɔ+ID+WA)', 'VALIDATE VERIFIED ✓ (Photo+ID+WA)', 'THIBITISHA ✓ (Picha+ID+WA)')}
                        </button>
                      </>
                    )}
                  </div>

                  {m.provider && (
                    <div className="pt-2 border-t border-emerald-200/70 flex flex-wrap items-center gap-2 text-[11px]">
                      <span className="font-extrabold text-[#071A3E]">
                        {tx(lang, 'Critères Badge Vérifié :', 'Bilembo ya Badge ya Botali :', 'Verified Badge Criteria:', 'Vigezo vya Beji Iliyothibitishwa:')}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded font-bold ${
                          Boolean(m.provider.avatarDataUrl || m.provider.photoUrl || m.user.avatarDataUrl)
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-500 border border-slate-200'
                        }`}
                      >
                        1. {tx(lang, 'Photo réelle', 'Fɔtɔ ya solo', 'Real photo', 'Picha halisi')} {Boolean(m.provider.avatarDataUrl || m.provider.photoUrl || m.user.avatarDataUrl) ? '✓' : '✗'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleVerifyProviderTier(m.provider!.id, true, {
                            idVerified: !Boolean(m.provider!.idVerified || m.provider!.idDocumentDataUrl),
                          })
                        }
                        className={`px-2 py-0.5 rounded font-bold ${
                          Boolean(m.provider.idVerified || m.provider.idDocumentDataUrl)
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-700 border border-slate-300'
                        }`}
                      >
                        2. {tx(lang, 'Pièce ID', 'Mokanda ID', 'ID Document', 'Kitambulisho')} {Boolean(m.provider.idVerified || m.provider.idDocumentDataUrl) ? '✓' : tx(lang, 'Activer', 'Pelisa', 'Enable', 'Washa')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleVerifyProviderTier(m.provider!.id, true, {
                            whatsappVerified: !Boolean(m.provider!.whatsappVerified ?? m.user.whatsappVerified),
                          })
                        }
                        className={`px-2 py-0.5 rounded font-bold ${
                          Boolean(m.provider.whatsappVerified ?? m.user.whatsappVerified)
                            ? 'bg-emerald-600 text-white'
                            : 'bg-white text-slate-700 border border-slate-300'
                        }`}
                      >
                        3. WhatsApp {Boolean(m.provider.whatsappVerified ?? m.user.whatsappVerified) ? '✓' : tx(lang, 'Activer', 'Pelisa', 'Enable', 'Washa')}
                      </button>
                    </div>
                  )}
                </div>

                {/* CARTE GPS */}
                <AdminProfileMap
                  name={m.user.name}
                  province={m.province}
                  commune={m.commune}
                  quartier={m.quartier}
                  gpsLat={m.gpsLat}
                  gpsLng={m.gpsLng}
                />

                {/* DEVIS / FACTURES / MESSAGES / PUBS / TRAÇABILITÉ DU MEMBRE */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Devis', 'Ba Devis', 'Quotes', 'Nukuu')} ({dossierModal.quotes.length})</p>
                    {dossierModal.quotes.slice(0, 4).map((q) => (
                      <p key={q.id} className="text-[11px] text-slate-600">
                        • {q.quoteNumber} · {q.service} ({q.status})
                      </p>
                    ))}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Factures', 'Ba Factures', 'Invoices', 'Ankara')} ({dossierModal.invoices.length})</p>
                    {dossierModal.invoices.slice(0, 4).map((i) => (
                      <p key={i.id} className="text-[11px] text-slate-600">
                        • {i.invoiceNumber} · {formatSingleCurrency(i.amountCdf, 'CDF')}
                      </p>
                    ))}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Publicités', 'Bapiblisite', 'Ads', 'Matangazo')} ({dossierModal.ads.length})</p>
                    {dossierModal.ads.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <span>{a.title} ({a.status})</span>
                        <button
                          type="button"
                          onClick={() => void handleAdAction(a.id, a.status === 'ACTIVE' ? 'PAUSER' : 'ACTIVER')}
                          className="text-[#071A3E] font-bold underline"
                        >
                          {a.status === 'ACTIVE' ? tx(lang, 'Pause', 'Pema', 'Pause', 'Simamisha') : tx(lang, 'Activer', 'Pelisa', 'Activate', 'Washa')}
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-xl border border-slate-200 p-3 space-y-1">
                    <p className="font-bold text-[#071A3E]">{tx(lang, 'Historique Traçabilité', 'Lisolo ya Landeli', 'Traceability History', 'Historia ya Ufuatiliaji')} ({dossierModal.traceability.length})</p>
                    {dossierModal.traceability.slice(0, 4).map((t) => (
                      <p key={t.id} className="text-[11px] text-slate-600 truncate">
                        • {t.traceNumber}: {t.summary}
                      </p>
                    ))}
                  </div>
                </div>
              </div>

              <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <a
                    href={`tel:${m.user.phone.replace(/[^\d+]/g, '')}`}
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                    {tx(lang, 'APPELER NORMAL', 'BENGA', 'REGULAR CALL', 'PIGA SIMU')}
                  </a>
                  <a
                    href={buildWhatsAppLink(
                      tx(lang, `Bonjour ${m.user.name}, message de l'Administrateur NAYOPRO.`, `Mbote ${m.user.name}, nsango uta na Mokambi NAYOPRO.`, `Hello ${m.user.name}, message from NAYOPRO Administrator.`, `Habari ${m.user.name}, ujumbe kutoka kwa Msimamizi wa NAYOPRO.`),
                      m.user.phone
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
                  >
                    WHATSAPP
                  </a>
                  <button
                    type="button"
                    disabled={isLocked(`dl-fiche-${m.user.id}`)}
                    onClick={() =>
                      void runLocked(
                        `dl-fiche-${m.user.id}`,
                        () => exportSingleMemberHtml(dossierModal),
                        { minSpinnerMs: 280 }
                      )
                    }
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-[#071A3E] text-xs font-bold disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <BusyLabel
                      busy={isLocked(`dl-fiche-${m.user.id}`)}
                      label={tx(lang, 'EXPORTER SA FICHE', 'BIMISA FISI NA YE', 'EXPORT DOSSIER', 'HAMISHA JALADA')}
                      loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                      icon={<Download className="w-3.5 h-3.5" />}
                    />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleBlockUser(m.user.id, m.isBlocked ? 'UNBLOCK' : 'BLOCK')}
                    className="px-3 py-2 rounded-xl bg-amber-100 text-amber-950 text-xs font-extrabold"
                  >
                    {m.isBlocked ? tx(lang, 'DÉBLOQUER', 'FUNGOLA', 'UNBLOCK', 'FUNGUA') : tx(lang, 'BLOQUER', 'KANGA', 'BLOCK', 'ZUIA')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPermBlockTargetUser(m.user)}
                    className="px-3 py-2 rounded-xl bg-slate-900 text-white text-xs font-extrabold"
                  >
                    {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK', 'ZUIA KABISA')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmUser(m.user)}
                    className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold"
                  >
                    {tx(lang, 'SUPPRIMER', 'LONGOLA', 'DELETE', 'FUTA')}
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {resetCodeTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleResetSecretCode} className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-3 border border-slate-200">
            <h3 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Réinitialiser Code Secret', 'Zongisa Code ya Sekele', 'Reset Secret Code', 'Weka Upya Nambari ya Siri')} — {resetCodeTarget.name}
            </h3>
            <p className="text-[11px] text-slate-600">
              {tx(
                lang,
                'Entrez 4 chiffres ou laissez vide pour créer automatiquement un nouveau code enregistré dans Firestore.',
                'Kotisa ba chiffres 4 to tika pamba mpo na kosala code ya sika.',
                'Enter 4 digits or leave empty to auto-create and save a new code in Firestore.',
                'Ingiza tarakimu 4 au acha wazi kuunda msimbo mpya kiotomatiki.'
              )}
            </p>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={resetCodeInput}
              onChange={(e) => setResetCodeInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder={tx(lang, '4 chiffres (ou vide = auto)', 'Code 4 chiffres (auto)', '4 digits (or empty = auto)', 'Tarakimu 4 (au wazi = auto)')}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num tracking-widest"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setResetCodeTarget(null)} className="px-3 py-2 rounded-xl text-xs font-bold text-slate-600">
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button type="submit" disabled={testAccountBusy} className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold disabled:opacity-50">
                {testAccountBusy
                  ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...')
                  : tx(lang, 'Créer & Enregistrer', 'Sala & Bomba', 'Create & Save', 'Unda & Hifadhi')}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteConfirmUser && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 border-2 border-red-500 space-y-4 shadow-2xl">
            <h3 className="font-display font-extrabold text-lg text-red-700">
              {tx(lang, 'Supprimer Définitivement ?', 'Longola Libela ?', 'Permanently Delete?', 'Futa Kabisa?')}
            </h3>
            <p className="text-xs text-slate-700">
              {tx(lang, 'Vous allez supprimer', 'Okolongola', 'You are about to delete', 'Unakaribia kufuta')} <strong>{deleteConfirmUser.name}</strong> ({deleteConfirmUser.matricule || deleteConfirmUser.role}). {tx(lang, 'Action irréversible.', 'Ezali na bozongi te.', 'This action cannot be undone.', 'Hatua hii haiwezi kutenduliwa.')}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteConfirmUser(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button type="button" onClick={() => void handleDeleteUser(deleteConfirmUser)} className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold">
                {tx(lang, 'Confirmer Suppression', 'Ndima Bolongoli', 'Confirm Delete', 'Thibitisha Kufuta')}
              </button>
            </div>
          </div>
        </div>
      )}

      {quoteDetailModal && (() => {
        const qProv = data.providers.find((p) => p.id === quoteDetailModal.providerId);
        const qAmount = quoteDetailModal.proposal?.totalCdf ?? (Number(quoteDetailModal.budgetCdf) || 0);
        return (
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 border border-slate-200 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Devis', 'Devis', 'Quote', 'Nukuu')} {quoteDetailModal.quoteNumber || quoteDetailModal.id}
                </h3>
                <button type="button" onClick={() => setQuoteDetailModal(null)}><X className="w-5 h-5" /></button>
              </div>
              <p><strong>{tx(lang, 'Client :', 'Client :', 'Client:', 'Mteja:')}</strong> {quoteDetailModal.clientName} ({quoteDetailModal.clientMatricule || '-'}) · {quoteDetailModal.clientPhone}</p>
              <p><strong>{tx(lang, 'Prestataire :', 'Expert :', 'Provider:', 'Mtoa huduma:')}</strong> {quoteDetailModal.providerName} ({quoteDetailModal.providerMatricule || '-'}){qProv?.phone ? ` · ${qProv.phone}` : ''}</p>
              <p><strong>{tx(lang, 'Service :', 'Mosala :', 'Service:', 'Huduma:')}</strong> {quoteDetailModal.service}</p>
              <p><strong>{tx(lang, 'Description :', 'Ndimbola :', 'Description:', 'Maelezo:')}</strong> {quoteDetailModal.proposal?.description || quoteDetailModal.details}</p>
              {qAmount > 0 && <MultiPrice amountCdf={qAmount} size="sm" />}
            </div>
          </div>
        );
      })()}

      {quotePhotosModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-3 border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, 'Photos du Problème', 'Bafɔtɔ ya Likambo', 'Problem Photos', 'Picha za Tatizo')} — {quotePhotosModal.quoteNumber || quotePhotosModal.id}
              </h3>
              <button type="button" onClick={() => setQuotePhotosModal(null)}><X className="w-5 h-5" /></button>
            </div>
            {!quotePhotosModal.photosDataUrls || quotePhotosModal.photosDataUrls.length === 0 ? (
              <p className="text-slate-500">{tx(lang, 'Aucune photo jointe à ce devis.', 'Fɔtɔ moko te na devis oyo.', 'No photos attached to this quote.', 'Hakuna picha zilizoambatanishwa na nukuu hii.')}</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {quotePhotosModal.photosDataUrls.map((src, i) => (
                  <img key={i} src={src} alt={`${tx(lang, 'Problème', 'Likambo', 'Problem', 'Tatizo')} ${i + 1}`} className="w-full h-40 object-contain rounded-xl border border-slate-200 bg-slate-50" />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {quoteCallPairModal && (() => {
        const qProvPhone = data.providers.find((p) => p.id === quoteCallPairModal.providerId)?.phone || '';
        return (
          <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Appeler les 2', 'Benga bango mibale', 'Call Both', 'Piga Wote Wawili')} — {quoteCallPairModal.quoteNumber || quoteCallPairModal.id}
                </h3>
                <button type="button" onClick={() => setQuoteCallPairModal(null)}><X className="w-5 h-5" /></button>
              </div>
              <div className="space-y-2">
                <a
                  href={`tel:${quoteCallPairModal.clientPhone.replace(/[^\d+]/g, '')}`}
                  className="w-full py-3 px-4 rounded-xl bg-[#071A3E] text-white font-bold flex items-center justify-between"
                >
                  <span>{tx(lang, 'Appeler Client', 'Benga Client', 'Call Client', 'Piga Mteja')} : {quoteCallPairModal.clientName}</span>
                  <span className="font-mono-num text-[#00C2A8]">{quoteCallPairModal.clientPhone}</span>
                </a>
                {qProvPhone ? (
                  <a
                    href={`tel:${qProvPhone.replace(/[^\d+]/g, '')}`}
                    className="w-full py-3 px-4 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold flex items-center justify-between"
                  >
                    <span>{tx(lang, 'Appeler Prestataire', 'Benga Expert', 'Call Provider', 'Piga Mtoa huduma')} : {quoteCallPairModal.providerName}</span>
                    <span className="font-mono-num">{qProvPhone}</span>
                  </a>
                ) : (
                  <p className="text-slate-500 text-center py-2">{tx(lang, 'Numéro prestataire indisponible.', 'Nimero ya expert ezali te.', 'Provider phone unavailable.', 'Namba ya mtoa huduma haipatikani.')}</p>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {invoicePdfModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full overflow-hidden border-2 border-[#071A3E] text-xs shadow-2xl">
            <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {settingsForm.logoDataUrl ? (
                  <img
                    src={settingsForm.logoDataUrl}
                    alt="Logo"
                    className="w-11 h-11 rounded-xl object-contain bg-white p-1"
                  />
                ) : (
                  <div className="w-11 h-11 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold text-xl flex items-center justify-center">
                    N
                  </div>
                )}
                <div>
                  <h3 className="font-display font-extrabold text-base">
                    {settingsForm.invoiceCompanyName || settingsForm.siteName || 'NAYOPRO RDC'}
                  </h3>
                  <p className="text-[11px] text-[#00C2A8] font-bold">
                    {tx(lang, 'Facture Officielle', 'Facture ya Leta', 'Official Invoice', 'Ankara Rasmi')} {invoicePdfModal.invoiceNumber}
                  </p>
                  <p className="text-[10px] text-slate-300">
                    {settingsForm.invoiceAddress || 'Kinshasa, RDC'} · {settingsForm.invoiceWhatsapp || settingsForm.supportWhatsapp}
                  </p>
                </div>
              </div>
              <button type="button" onClick={() => setInvoicePdfModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-slate-50 rounded-xl p-3 border border-slate-200">
                <div>
                  <p className="text-[10px] font-extrabold text-[#00C2A8] uppercase">{tx(lang, 'Payeur (Client)', 'Mofuti (Client)', 'Payer (Client)', 'Mlipaji (Mteja)')}</p>
                  <p className="font-bold text-[#071A3E]">{invoicePdfModal.clientName}</p>
                  <p className="font-mono-num text-slate-500">{invoicePdfModal.clientMatricule} · {invoicePdfModal.clientPhone}</p>
                </div>
                <div>
                  <p className="text-[10px] font-extrabold text-[#00C2A8] uppercase">{tx(lang, 'Bénéficiaire', 'Mozwi', 'Beneficiary', 'Mnufaika')}</p>
                  <p className="font-bold text-[#071A3E]">{invoicePdfModal.providerName}</p>
                  <p className="font-mono-num text-slate-500">{invoicePdfModal.providerMatricule} · {invoicePdfModal.paymentMethod}</p>
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[#071A3E]">{invoicePdfModal.service}</p>
                  <p className="text-[11px] text-slate-500">
                    {tx(lang, 'Qté :', 'Motango :', 'Qty:', 'Idadi:')} {invoicePdfModal.quantity || 1} ×{' '}
                    {formatSingleCurrency(
                      invoicePdfModal.unitPriceCdf || Math.round(invoicePdfModal.amountCdf / Math.max(1, invoicePdfModal.quantity || 1)),
                      'CDF'
                    )}
                  </p>
                </div>
                <p className="text-base font-extrabold font-mono-num text-[#071A3E]">
                  {formatSingleCurrency(invoicePdfModal.amountCdf, 'CDF')}
                </p>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-dashed border-slate-200">
                <p className="text-[11px] text-slate-500">{tx(lang, 'TVA non applicable (plateforme de mise en relation)', 'TVA ezali te (esika ya kokutana)', 'VAT not applicable (matching platform)', 'VAT haitumiki (jukwaa la kuunganisha)')}</p>
                {settingsForm.invoiceStampDataUrl ? (
                  <img src={settingsForm.invoiceStampDataUrl} alt={tx(lang, 'Cachet officiel', 'Cachet ya leta', 'Official stamp', 'Muhuri rasmi')} className="h-14 object-contain" />
                ) : (
                  <div className="px-3 py-1.5 rounded-xl border-2 border-[#071A3E] text-[10px] font-extrabold text-[#071A3E] text-center">
                    {tx(lang, 'CACHET OFFICIEL', 'CACHET YA LETA', 'OFFICIAL STAMP', 'MUHURI RASMI')} · {settingsForm.invoiceSignatureLabel || 'Direction NAYOPRO'}
                  </div>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-2">
                <a
                  href={buildWhatsAppLink(
                    `${tx(lang, 'Facture Officielle NAYOPRO', 'Facture ya Leta NAYOPRO', 'NAYOPRO Official Invoice', 'Ankara Rasmi ya NAYOPRO')} ${invoicePdfModal.invoiceNumber}\nService : ${invoicePdfModal.service}\nTotal : ${formatSingleCurrency(invoicePdfModal.amountCdf, 'CDF')}`,
                    invoicePdfModal.clientPhone
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white font-extrabold"
                >
                  {tx(lang, 'Envoyer WhatsApp', 'Tinda WhatsApp', 'Send WhatsApp', 'Tuma WhatsApp')}
                </a>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 text-[#071A3E] font-bold"
                >
                  <Printer className="w-4 h-4" />
                  {tx(lang, 'Imprimer PDF', 'Imprimer PDF', 'Print PDF', 'Chapisha PDF')}
                </button>
                <button
                  type="button"
                  disabled={isLocked(`dl-inv-modal-${invoicePdfModal.id}`)}
                  onClick={() =>
                    void runLocked(
                      `dl-inv-modal-${invoicePdfModal.id}`,
                      () => downloadInvoiceHtml(invoicePdfModal),
                      { minSpinnerMs: 280 }
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <BusyLabel
                    busy={isLocked(`dl-inv-modal-${invoicePdfModal.id}`)}
                    label={tx(lang, 'Télécharger', 'Kokitisa', 'Download', 'Pakua')}
                    loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                    icon={<Download className="w-4 h-4" />}
                  />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {previewAdModal && (() => {
        const seenModalUrls = new Set<string>();
        const modalMedia: Array<{ id: string; type: 'PHOTO' | 'VIDEO'; dataUrl: string }> = [];
        const pushModalPhoto = (url?: string, id?: string) => {
          const u = typeof url === 'string' ? url.trim() : '';
          if (!u || seenModalUrls.has(u)) return;
          seenModalUrls.add(u);
          modalMedia.push({ id: id || `p-${modalMedia.length}`, type: 'PHOTO', dataUrl: u });
        };
        if (Array.isArray(previewAdModal.imageUrls)) {
          previewAdModal.imageUrls.forEach((u, i) => pushModalPhoto(u, `iu-${i}`));
        }
        pushModalPhoto(previewAdModal.imageUrl, 'img-main');
        pushModalPhoto(previewAdModal.photoDataUrl, 'p-main');
        if (Array.isArray(previewAdModal.mediaItems)) {
          previewAdModal.mediaItems.forEach((m) => {
            if (m.type === 'PHOTO') pushModalPhoto(m.mediaUrl || m.dataUrl, m.id);
          });
        }
        const vidUrl =
          previewAdModal.videoUrl ||
          previewAdModal.videoDataUrl ||
          previewAdModal.mediaItems?.find((m) => m.type === 'VIDEO')?.mediaUrl ||
          previewAdModal.mediaItems?.find((m) => m.type === 'VIDEO')?.dataUrl ||
          '';
        if (vidUrl && !seenModalUrls.has(vidUrl)) {
          modalMedia.push({ id: 'v-main', type: 'VIDEO', dataUrl: vidUrl });
        }
        const safeIdx = modalMedia.length > 0 ? Math.min(previewAdCarouselIdx, modalMedia.length - 1) : 0;
        const activeMedia = modalMedia[safeIdx];
        const modalAudioUrl = typeof previewAdModal.audioUrl === 'string' ? previewAdModal.audioUrl.trim() : '';
        const modalClientLink = normalizeClientLink(previewAdModal.lien);
        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 text-xs shadow-2xl">
              <div className="px-4 py-3 bg-[#071A3E] text-white flex items-center justify-between gap-2">
                <div className="min-w-0 flex flex-wrap items-center gap-2">
                  <strong className="text-sm whitespace-normal break-words">{previewAdModal.title}</strong>
                  <span className="px-2 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] font-extrabold text-[10px] shrink-0">
                    {previewAdModal.status}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    stopActiveAdAudio();
                    setPreviewAdAudioPlaying(false);
                    setPreviewAdModal(null);
                  }}
                  className="shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative bg-[#071A3E] flex items-center justify-center p-3">
                {activeMedia ? (
                  activeMedia.type === 'VIDEO' ? (
                    <NetflixVideoPlayer
                      src={activeMedia.dataUrl}
                      muted={adminPreviewVideoMuted}
                      onToggleMute={() => setAdminPreviewVideoMuted((prev) => !prev)}
                      canSwitchMedia={modalMedia.length > 1}
                      isFirstMedia={safeIdx === 0}
                      loopVideo={modalMedia.length <= 1}
                      onPrev={() => setPreviewAdCarouselIdx((safeIdx - 1 + modalMedia.length) % modalMedia.length)}
                      onNext={() => setPreviewAdCarouselIdx((safeIdx + 1) % modalMedia.length)}
                      initialShowControls={true}
                      className="relative w-full h-[280px] sm:h-[320px] bg-black flex items-center justify-center overflow-hidden rounded-lg select-none"
                      videoClassName="w-full h-full max-h-full object-contain bg-black"
                    />
                  ) : (
                    <img
                      src={activeMedia.dataUrl}
                      alt={previewAdModal.title}
                      loading="lazy"
                      onError={(e) => {
                        const fallback = DEFAULT_NAYO_AD_IMAGE;
                        if (e.currentTarget.src !== fallback) e.currentTarget.src = fallback;
                      }}
                      className="block max-w-full max-h-[300px] w-auto h-auto mx-auto object-contain rounded-lg"
                    />
                  )
                ) : (
                  <p className="p-8 text-white whitespace-normal break-words">{previewAdModal.description}</p>
                )}
                {modalMedia.length > 1 && (
                  <>
                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-full bg-black/70 text-white font-mono-num text-[11px] font-bold">
                      {safeIdx + 1} / {modalMedia.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewAdCarouselIdx((safeIdx - 1 + modalMedia.length) % modalMedia.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewAdCarouselIdx((safeIdx + 1) % modalMedia.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
              <div className="p-4 bg-[#071A3E] text-white border-t border-white/15 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#071A3E] font-black text-[10px]">
                    {previewAdModal.isFounderAd ? 'NAYOPRO' : previewAdModal.providerName}
                  </span>
                  {previewAdModal.priceLabel && (
                    <span className="px-2 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] font-black text-[10px]">
                      {previewAdModal.priceLabel}
                    </span>
                  )}
                </div>
                <p className="font-display font-bold text-sm whitespace-normal break-words">{previewAdModal.title}</p>
                {previewAdModal.description && (
                  <p className="text-xs text-slate-200 whitespace-normal break-words">{previewAdModal.description}</p>
                )}
                {(modalAudioUrl || modalClientLink) && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {modalAudioUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          if (previewAdAudioPlaying) {
                            stopActiveAdAudio();
                            setPreviewAdAudioPlaying(false);
                            return;
                          }
                          stopActiveAdAudio();
                          try {
                            const audio = new Audio(modalAudioUrl);
                            audio.loop = false;
                            audio.onended = () => setPreviewAdAudioPlaying(false);
                            audio.onerror = () => setPreviewAdAudioPlaying(false);
                            notifyAudioWillPlay(audio);
                            setPreviewAdAudioPlaying(true);
                            audio.play().catch(() => setPreviewAdAudioPlaying(false));
                          } catch {
                            setPreviewAdAudioPlaying(false);
                          }
                        }}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-black text-[11px] ${
                          previewAdAudioPlaying ? 'bg-red-500 text-white' : 'bg-[#FFC107] text-[#071A3E]'
                        }`}
                      >
                        {previewAdAudioPlaying ? '⏹ Stop' : '🔊 Écouter'}
                      </button>
                    )}
                    {modalClientLink && (
                      <a
                        href={modalClientLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold text-[11px]"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>VOIR lien</span>
                      </a>
                    )}
                  </div>
                )}
              </div>
              <div className="p-4 flex flex-wrap items-center justify-between gap-2 bg-slate-50">
                <p className="text-slate-700">
                  {tx(lang, 'Position :', 'Esika :', 'Position:', 'Nafasi:')} <strong>{previewAdModal.position || 'HAUT'}</strong> · {tx(lang, 'Signalements :', 'Bofundi :', 'Reports:', 'Ripoti:')}{' '}
                  <strong>{previewAdModal.reportsCount || 0}</strong> · {tx(lang, 'Fin :', 'Suka :', 'End:', 'Mwisho:')}{' '}
                  <strong>{formatDateTimeFr(previewAdModal.endAt)}</strong>
                </p>
                <button
                  type="button"
                  onClick={() => {
                    const ad = previewAdModal;
                    stopActiveAdAudio();
                    setPreviewAdAudioPlaying(false);
                    setPreviewAdModal(null);
                    void handleStartEditAd(ad);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                >
                  {tx(lang, 'Modifier cette Campagne', 'Bongisa Kampanye oyo', 'Edit this Campaign', 'Hariri Kampeni hii')}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {draftAdPreviewOpen && adMediaItems.length > 0 && (() => {
        const safeIdx = Math.min(draftPreviewIdx, adMediaItems.length - 1);
        const cur = adMediaItems[safeIdx];
        return (
          <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[92vh] overflow-y-auto border border-slate-200 text-xs shadow-2xl">
              <div className="px-4 py-3 bg-[#071A3E] text-white flex items-center justify-between">
                <strong>{tx(lang, 'Aperçu Campagne', 'Botali Kampanye', 'Campaign Preview', 'Hakikisho la Kampeni')} ({safeIdx + 1} / {adMediaItems.length})</strong>
                <button type="button" onClick={() => setDraftAdPreviewOpen(false)}>
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="relative bg-[#071A3E] flex items-center justify-center p-3">
                {cur.type === 'VIDEO' ? (
                    <NetflixVideoPlayer
                      src={cur.dataUrl}
                      muted={adminPreviewVideoMuted}
                      onToggleMute={() => setAdminPreviewVideoMuted((prev) => !prev)}
                      canSwitchMedia={adMediaItems.length > 1}
                      isFirstMedia={safeIdx === 0}
                      loopVideo={adMediaItems.length <= 1}
                      onPrev={() => setDraftPreviewIdx((safeIdx - 1 + adMediaItems.length) % adMediaItems.length)}
                      onNext={() => setDraftPreviewIdx((safeIdx + 1) % adMediaItems.length)}
                      initialShowControls={true}
                      className="relative w-full h-[280px] sm:h-[320px] bg-black flex items-center justify-center overflow-hidden rounded-lg select-none"
                      videoClassName="w-full h-full max-h-full object-contain bg-black"
                    />
                ) : (
                  <img
                    src={cur.dataUrl}
                    alt={tx(lang, 'Aperçu', 'Botali', 'Preview', 'Hakikisho')}
                    loading="lazy"
                    className="block max-w-full w-auto h-auto mx-auto object-contain rounded-lg"
                  />
                )}
                {adMediaItems.length > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setDraftPreviewIdx((safeIdx - 1 + adMediaItems.length) % adMediaItems.length)}
                      className="absolute left-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDraftPreviewIdx((safeIdx + 1) % adMediaItems.length)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/60 text-white flex items-center justify-center"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
              </div>
              <div className="p-4 bg-[#071A3E] text-white border-t border-white/15 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#071A3E] font-black text-[10px]">
                    {adPublisherMode === 'EXTERNE' ? (adNomSociete || 'Partenaire') : (selectedAccountLabel || 'NAYOPRO')}
                  </span>
                  {adPublisherMode === 'EXTERNE' && (
                    <span className="px-2 py-0.5 rounded bg-sky-500 text-white font-black text-[10px]">
                      Partenaire
                    </span>
                  )}
                  {adPriceLabel && (
                    <span className="px-2 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] font-black text-[10px]">
                      {adPriceLabel}
                    </span>
                  )}
                </div>
                <p className="font-display font-bold text-sm whitespace-normal break-words">
                  {adTitle || adNomSociete || tx(lang, 'Titre de la publicité', 'Nkombo ya piblisite', 'Ad title', 'Kichwa cha tangazo')}
                </p>
                {adDesc && <p className="text-xs text-slate-200 whitespace-normal break-words">{adDesc}</p>}
              </div>
            </div>
          </div>
        );
      })()}

      {activationTargetUser && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 border border-slate-200 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-[#00C2A8] uppercase">
                  {tx(lang, 'Activation Fondateur · 10 Durées', 'Bopelisi ya Fondateur · Ntango 10', 'Founder Activation · 10 Durations', 'Uanzishaji wa Mwanzilishi · Muda 10')}
                </p>
                <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                  {activationTargetUser.name} ({activationTargetUser.matricule || activationTargetUser.jobMatricule || tx(lang, 'Membre', 'Mosangani', 'Member', 'Mwanachama')})
                </h3>
              </div>
              <button type="button" onClick={() => setActivationTargetUser(null)}><X className="w-5 h-5" /></button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, "Date de début d'activation", 'Mokolo ya ebandeli ya bopelisi', 'Activation start date', 'Tarehe ya kuanza')}
              </label>
              <input
                type="date"
                value={activationStartDate}
                onChange={(e) => setActivationStartDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>

            <div>
              <p className="font-bold text-slate-700 mb-1.5">
                {tx(lang, 'Choisir la durée exacte :', 'Pona ntango ya solo :', 'Choose exact duration:', 'Chagua muda kamili:')}
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {getFounderDurations(lang).map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    onClick={() => setActivationDuration(d.key)}
                    className={`py-2 px-2 rounded-xl font-extrabold border ${
                      activationDuration === d.key
                        ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                        : 'bg-slate-50 text-[#071A3E] border-slate-200'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2">
              <button
                type="button"
                disabled={activationBusy}
                onClick={() =>
                  void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'ACTIVER', activationStartDate)
                }
                className="py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
              >
                {tx(lang, 'ACTIVER', 'PELISA', 'ACTIVATE', 'WASHA')}
              </button>
              <button
                type="button"
                disabled={activationBusy}
                onClick={() => void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'PROLONGER')}
                className="py-2.5 rounded-xl bg-[#071A3E] text-white font-extrabold"
              >
                {tx(lang, 'PROLONGER', 'KOBOKISA', 'EXTEND', 'ONGEZA')}
              </button>
              <button
                type="button"
                disabled={activationBusy}
                onClick={() => void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'RACCOURCIR')}
                className="py-2.5 rounded-xl bg-amber-100 text-amber-950 font-extrabold"
              >
                {tx(lang, 'RACCOURCIR', 'KITISA', 'SHORTEN', 'PUNGUZA')}
              </button>
              <button
                type="button"
                disabled={activationBusy}
                onClick={() => void handleFounderPlanAction(activationTargetUser.id, activationDuration, 'DESACTIVER')}
                className="py-2.5 rounded-xl bg-red-600 text-white font-extrabold"
              >
                {tx(lang, 'DÉSACTIVER', 'BOMA', 'DEACTIVATE', 'ZIMA')}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentModalUser && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleValidatePaymentSubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border border-slate-200 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                {tx(lang, 'Valider Paiement', 'Ndima Lifuti', 'Validate Payment', 'Thibitisha Malipo')} — {paymentModalUser.name}
              </h3>
              <button type="button" onClick={() => setPaymentModalUser(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={payOpInput}
                onChange={(e) => setPayOpInput(e.target.value as PaymentOperator)}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
              >
                <option value="M-Pesa">M-Pesa</option>
                <option value="Airtel Money">Airtel Money</option>
                <option value="Orange Money">Orange Money</option>
              </select>
              <select
                value={payCurrencyInput}
                onChange={(e) => setPayCurrencyInput(e.target.value as 'CDF' | 'USD' | 'EUR')}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
              >
                <option value="CDF">CDF</option>
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                min={1000}
                required
                value={payAmountInput}
                onChange={(e) => setPayAmountInput(e.target.value)}
                placeholder={tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}
                className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
              <input
                type="date"
                value={payDateInput}
                onChange={(e) => setPayDateInput(e.target.value)}
                className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
            <input
              type="text"
              value={payRefInput}
              onChange={(e) => setPayRefInput(e.target.value)}
              placeholder={tx(lang, 'Référence transaction / reçu (optionnel)', 'Référence / reçu (soki ozali na yango)', 'Transaction / receipt reference (optional)', 'Rejea ya muamala / risiti (hiari)')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <label className="w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50">
              <Upload className="w-4 h-4 text-[#00C2A8]" />
              <span>
                {payProofName
                  ? `${tx(lang, 'Preuve :', 'Elembo :', 'Proof:', 'Uthibitisho:')} ${payProofName}`
                  : tx(lang, 'Joindre capture reçu (optionnel)', 'Bakisa fɔtɔ ya reçu (optionnel)', 'Attach receipt screenshot (optional)', 'Ambatisha picha ya risiti (hiari)')}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  setPayProofName(f.name);
                  const compressed = await compressImageFile(f, 900, 0.75);
                  setPayProofDataUrl(compressed);
                }}
              />
            </label>
            <button type="submit" disabled={payBusy} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
              {payBusy
                ? tx(lang, 'Validation...', 'Ezali kondima...', 'Validating...', 'Inathibitisha...')
                : tx(lang, 'Valider le Paiement & Émettre Reçu', 'Ndima Lifuti & Bimisa Reçu', 'Validate Payment & Issue Receipt', 'Thibitisha Malipo na Toa Risiti')}
            </button>
          </form>
        </div>
      )}

      {permBlockTargetUser && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handlePermanentBlockSubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border-2 border-red-600 text-xs shadow-2xl">
            <h3 className="font-display font-extrabold text-base text-red-700">
              {tx(lang, 'Bloquer Définitivement ce Numéro ?', 'Kanga Nimero oyo Libela ?', 'Permanently Block This Number?', 'Zuia Namba Hii Kabisa?')}
            </h3>
            <p className="text-slate-700">
              <strong>{permBlockTargetUser.name}</strong> ({permBlockTargetUser.phone}) {tx(lang, 'sera suspendu ET son numéro ne pourra plus jamais recréer de compte sur NAYOPRO.', 'akokangama mpe nimero na ye ekokoka lisusu kosala compte na NAYOPRO te.', 'will be suspended AND this number will never be able to create an account on NAYOPRO again.', 'atasimamishwa NA namba hii haitaweza kuunda akaunti tena kwenye NAYOPRO.')}
            </p>
            <input
              type="text"
              required
              value={permBlockReason}
              onChange={(e) => setPermBlockReason(e.target.value)}
              placeholder={tx(lang, 'Motif du blocage définitif...', 'Ntina ya bokangi libela...', 'Reason for permanent block...', 'Sababu ya kuzuia kabisa...')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPermBlockTargetUser(null)} className="px-4 py-2 rounded-xl border border-slate-300 font-bold">
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-red-600 text-white font-extrabold">
                {tx(lang, 'BLOQUER DÉFINITIVEMENT', 'KANGA LIBELA', 'PERMANENTLY BLOCK', 'ZUIA KABISA')}
              </button>
            </div>
          </form>
        </div>
      )}

      {problemZoomPhoto && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4" onClick={() => setProblemZoomPhoto(null)}>
          <div className="max-w-2xl w-full bg-white rounded-2xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
            <div className="px-4 py-2.5 bg-[#071A3E] text-white flex justify-between items-center text-xs">
              <strong>{tx(lang, 'Photo du Problème', 'Fɔtɔ ya Likambo', 'Problem Photo', 'Picha ya Tatizo')}</strong>
              <button type="button" onClick={() => setProblemZoomPhoto(null)}><X className="w-4 h-4" /></button>
            </div>
            <img src={problemZoomPhoto} alt={tx(lang, 'Zoom problème', 'Fɔtɔ ya likambo', 'Problem zoom', 'Picha ya tatizo')} className="w-full max-h-[80vh] object-contain bg-slate-950" />
          </div>
        </div>
      )}

      {likersAdModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, "J'aime sur", 'Likes na', 'Likes on', 'Waliopenda')} « {likersAdModal.title} » ({likersAdModal.likesCount ?? (likersAdModal.likedBy?.length || 0)})
              </h3>
              <button type="button" onClick={() => setLikersAdModal(null)}><X className="w-5 h-5" /></button>
            </div>
            {!likersAdModal.likedBy || likersAdModal.likedBy.length === 0 ? (
              <p className="text-slate-500">{tx(lang, "Aucun j'aime enregistré.", 'Like moko te.', 'No likes recorded.', 'Hakuna waliopenda.')}</p>
            ) : (
              <div className="space-y-1.5 max-h-64 overflow-y-auto">
                {likersAdModal.likedBy.map((l) => (
                  <div key={l.userId} className="flex justify-between p-2 rounded-lg bg-slate-50">
                    <span className="font-bold text-[#071A3E]">{l.userName} ({l.userMatricule})</span>
                    <span className="font-mono-num text-slate-500">{new Date(l.likedAt).toLocaleDateString()}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {espaceDetailModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">{espaceDetailModal.title}</h3>
              <button type="button" onClick={() => setEspaceDetailModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <p className="text-slate-700">{espaceDetailModal.description}</p>
            {espaceDetailModal.photoDataUrl && (
              <img src={espaceDetailModal.photoDataUrl} alt={espaceDetailModal.title} className="max-h-64 w-full object-contain rounded-xl bg-slate-50" />
            )}
          </div>
        </div>
      )}

      {sosMapModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-5 space-y-3 border border-red-400 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-red-700">
                {tx(lang, 'Position SOS', 'Esika ya SOS', 'SOS Location', 'Mahali pa SOS')} — {sosMapModal.sosNumber} ({sosMapModal.userName})
              </h3>
              <button type="button" onClick={() => setSosMapModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <AdminProfileMap
              name={sosMapModal.userName}
              province={sosMapModal.province}
              commune={sosMapModal.commune}
              quartier={sosMapModal.quartier || ''}
              gpsLat={sosMapModal.gpsLat}
              gpsLng={sosMapModal.gpsLng}
            />
          </div>
        </div>
      )}

      {conversationModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white w-full sm:max-w-2xl max-h-[88vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col border border-slate-200">
            <div className="px-5 py-4 bg-[#071A3E] text-white flex items-center justify-between">
              <strong className="text-sm">
                {conversationModal.clientName} ↔ {conversationModal.partnerName}
              </strong>
              <button type="button" onClick={() => setConversationModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-2 bg-slate-50 text-xs">
              {conversationModal.messages.map((msg) => (
                <div key={msg.id} className="rounded-xl bg-white border border-slate-200 p-3">
                  <p className="font-bold text-[#071A3E]">{msg.senderName} ({msg.senderMatricule})</p>
                  <p className="text-slate-700 mt-0.5">{msg.text}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {proofModalProvider && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, 'Preuves Paiement', 'Bilembo ya Lifuti', 'Payment Proofs', 'Uthibitisho wa Malipo')} — {proofModalProvider.provider.name}
              </h3>
              <button type="button" onClick={() => setProofModalProvider(null)}><X className="w-5 h-5" /></button>
            </div>
            {proofModalProvider.payments.map((pay) => (
              <div key={pay.id} className="rounded-xl border border-slate-200 p-3 space-y-1">
                <p className="font-bold">{formatSingleCurrency(pay.paidAmount ?? pay.amountCdf, pay.currency ?? 'CDF')} ({pay.operator})</p>
                <p className="font-mono-num">
                  {tx(lang, 'Réf:', 'Réf:', 'Ref:', 'Rejea:')} {pay.transactionRef} · {tx(lang, 'Reçu:', 'Reçu:', 'Receipt:', 'Risiti:')} {pay.receiptCode}
                </p>
                {pay.proofDataUrl && <img src={pay.proofDataUrl} alt={tx(lang, 'Capture', 'Fɔtɔ', 'Screenshot', 'Picha')} className="max-h-40 rounded-lg object-contain" />}
              </div>
            ))}
          </div>
        </div>
      )}

      {capturePreviewPayment && (
        <div
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => {
            setCapturePreviewPayment(null);
            setCaptureZoomed(false);
          }}
        >
          <div
            className="max-w-3xl w-full bg-white rounded-3xl overflow-hidden shadow-2xl border border-slate-200 text-xs"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#071A3E] text-white flex items-center justify-between gap-2">
              <div>
                <p className="font-display font-extrabold text-sm">
                  {capturePreviewPayment.providerName}{' '}
                  <span className="text-[#00C2A8]">
                    ({capturePreviewPayment.categoryLabel || `Catégorie ${capturePreviewPayment.categoryCode || 'C'}`})
                  </span>
                </p>
                <p className="text-[11px] text-[#FFC107] font-mono-num">
                  {capturePreviewPayment.operator} · {formatSpaced(capturePreviewPayment.paidAmountCdf ?? capturePreviewPayment.amountCdf)} CDF · Réf:{' '}
                  {capturePreviewPayment.transactionRef} · {capturePreviewPayment.payerPhone || '-'} · {formatDateTimeExactCongo(capturePreviewPayment.createdAt, lang).full}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {capturePreviewPayment.proofDataUrl && (
                  <button
                    type="button"
                    onClick={() => setCaptureZoomed((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold"
                  >
                    <ZoomIn className="w-4 h-4" />
                    <span>{captureZoomed ? '100%' : tx(lang, 'Zoom +', 'Zoom +', 'Zoom +')}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCapturePreviewPayment(null);
                    setCaptureZoomed(false);
                  }}
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            {capturePreviewPayment.proofDataUrl && (
              <div className="max-h-[70vh] overflow-auto bg-slate-950 flex items-center justify-center">
                <img
                  src={capturePreviewPayment.proofDataUrl}
                  alt={capturePreviewPayment.providerName}
                  className={captureZoomed ? 'w-[165%] max-w-none cursor-zoom-out' : 'w-full max-h-[65vh] object-contain cursor-zoom-in'}
                  onClick={() => setCaptureZoomed((prev) => !prev)}
                />
              </div>
            )}
            {capturePreviewPayment.status === 'En attente' && (
              <div className="p-4 flex items-center justify-end gap-2 bg-slate-50 border-t border-slate-200">
                <button
                  type="button"
                  disabled={paymentDecisionBusyId === capturePreviewPayment.id}
                  onClick={() => void handlePaymentCaptureDecision(capturePreviewPayment, 'REFUSER')}
                  className="px-4 py-2.5 rounded-xl bg-red-600 text-white font-extrabold"
                >
                  REFUSER
                </button>
                <button
                  type="button"
                  disabled={paymentDecisionBusyId === capturePreviewPayment.id}
                  onClick={() => void handlePaymentCaptureDecision(capturePreviewPayment, 'VALIDER')}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                >
                  VALIDER
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {orderDetailModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 space-y-3 border border-slate-200 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E]">
                {tx(lang, 'Commande', 'Komande', 'Order', 'Agizo')} {orderDetailModal.orderNumber || orderDetailModal.id}
              </h3>
              <button type="button" onClick={() => setOrderDetailModal(null)}><X className="w-5 h-5" /></button>
            </div>
            <p><strong>{tx(lang, 'Produit :', 'Eloko :', 'Product:', 'Bidhaa:')}</strong> {orderDetailModal.materialName}</p>
            <p><strong>{tx(lang, 'Quantité :', 'Motango :', 'Quantity:', 'Idadi:')}</strong> {orderDetailModal.quantity} × {formatSingleCurrency(orderDetailModal.unitPriceCdf, 'CDF')}</p>
            <p><strong>{tx(lang, 'Total :', 'Mobimba :', 'Total:', 'Jumla:')}</strong> {formatSingleCurrency(orderDetailModal.totalCdf, 'CDF')}</p>
            <p><strong>{tx(lang, 'Client :', 'Client :', 'Client:', 'Mteja:')}</strong> {orderDetailModal.clientName} ({orderDetailModal.clientMatricule || tx(lang, 'Invité', 'Mopaya', 'Guest', 'Mgeni')}) · {orderDetailModal.clientPhone}</p>
            <p><strong>{tx(lang, 'Lieu :', 'Esika :', 'Location:', 'Mahali:')}</strong> {orderDetailModal.province || 'Kinshasa'} · {orderDetailModal.commune}</p>
            <p><strong>{tx(lang, 'Statut actuel :', 'Ezalela :', 'Current status:', 'Hali ya sasa:')}</strong> {orderDetailModal.status}</p>
            {orderDetailModal.whatsappAlertMessage && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950">
                {orderDetailModal.whatsappAlertMessage}
              </div>
            )}
          </div>
        </div>
      )}

      {rentTargetMach && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleRentMachinerySubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border border-slate-200 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                {tx(lang, 'Louer :', 'Futa :', 'Rent:', 'Kodisha:')} {rentTargetMach.name}
              </h3>
              <button type="button" onClick={() => setRentTargetMach(null)}><X className="w-5 h-5" /></button>
            </div>
            {rentError && <div className="p-3 rounded-xl bg-red-50 text-red-700 font-bold">{rentError}</div>}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Date début *', 'Mokolo ya ebandeli *', 'Start date *', 'Tarehe ya kuanza *')}</label>
                <input
                  type="date"
                  required
                  value={rentStartDate}
                  onChange={(e) => setRentStartDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Date fin *', 'Mokolo ya suka *', 'End date *', 'Tarehe ya mwisho *')}</label>
                <input
                  type="date"
                  required
                  value={rentEndDate}
                  onChange={(e) => setRentEndDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>
            <input
              type="text"
              required
              value={rentClientName}
              onChange={(e) => setRentClientName(e.target.value)}
              placeholder={tx(lang, 'Nom complet client / chantier *', 'Nkombo ya client / chantier *', 'Client / site full name *', 'Jina kamili la mteja / eneo la kazi *')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="tel"
              required
              value={rentClientPhone}
              onChange={(e) => setRentClientPhone(e.target.value)}
              placeholder={tx(lang, 'Téléphone WhatsApp client *', 'Telefone WhatsApp ya client *', 'Client WhatsApp phone *', 'Simu ya WhatsApp ya mteja *')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <div className="grid grid-cols-2 gap-2">
              <select
                value={rentProvince}
                onChange={(e) => {
                  setRentProvince(e.target.value);
                  setRentCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                }}
                className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
              >
                {DRC_PROVINCES.map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
              <input
                type="text"
                value={rentCommune}
                onChange={(e) => setRentCommune(e.target.value)}
                placeholder={tx(lang, 'Commune chantier', 'Komini ya chantier', 'Site municipality', 'Manispaa ya eneo la kazi')}
                className="rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>
            <input
              type="text"
              value={rentNotes}
              onChange={(e) => setRentNotes(e.target.value)}
              placeholder={tx(lang, 'Notes chantier (optionnel)', 'Maloba ya chantier (optionnel)', 'Site notes (optional)', 'Maelezo ya eneo la kazi (hiari)')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <button type="submit" disabled={rentBusy} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
              {rentBusy
                ? tx(lang, 'Vérification dates...', 'Ezali kotala mikolo...', 'Checking dates...', 'Inakagua tarehe...')
                : tx(lang, 'Confirmer Location (Anti-chevauchement)', 'Ndima Bofuti (Kokutana mikolo te)', 'Confirm Rental (No overlap)', 'Thibitisha Ukodishaji')}
            </button>
          </form>
        </div>
      )}

      {calendarMach && (() => {
        const machRentals = (data.machineryRentals || []).filter((r) => r.machineryId === calendarMach.id);
        return (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-5 space-y-3 border border-slate-200 text-xs">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Calendrier', 'Manaka', 'Calendar', 'Kalenda')} — {calendarMach.name}
                </h3>
                <button type="button" onClick={() => setCalendarMach(null)}><X className="w-5 h-5" /></button>
              </div>
              {machRentals.length === 0 ? (
                <p className="text-slate-500">{tx(lang, 'Aucune réservation pour cet engin. Toutes les dates sont disponibles.', 'Bozwi moko te mpo na masini oyo. Mikolo nyonso ezali pamba.', 'No bookings for this equipment. All dates are available.', 'Hakuna nafasi zilizohifadhiwa kwa kifaa hiki. Tarehe zote zinapatikana.')}</p>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto">
                  {machRentals.map((r) => (
                    <div key={r.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#071A3E]">{r.rentalNumber} · {r.startDate} → {r.endDate}</p>
                        <p className="text-slate-600">{r.clientName} ({r.commune}) · {r.status}</p>
                      </div>
                      <span className={`px-2 py-0.5 rounded font-extrabold text-[10px] ${
                        r.status === 'EN COURS' ? 'bg-amber-100 text-amber-950' : 'bg-emerald-100 text-emerald-900'
                      }`}>
                        {r.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {replacePartnerTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={handleReplacePartnerSubmit} className="bg-white rounded-3xl max-w-md w-full p-6 space-y-3 border border-slate-200 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                {tx(lang, 'Remplacer en 1 clic :', 'Kitisa na klik moko :', 'Replace in 1 click:', 'Badilisha kwa kubofya 1:')} {replacePartnerTarget.name}
              </h3>
              <button type="button" onClick={() => setReplacePartnerTarget(null)}><X className="w-5 h-5" /></button>
            </div>
            <input
              type="text"
              required
              value={replaceName}
              onChange={(e) => setReplaceName(e.target.value)}
              placeholder={tx(lang, 'Nom du nouveau partenaire *', 'Nkombo ya partenaire ya sika *', 'New partner name *', 'Jina la mshirika mpya *')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={replaceSubtitle}
              onChange={(e) => setReplaceSubtitle(e.target.value)}
              placeholder={tx(lang, 'Sous-titre / Secteur', 'Mosala / Secteur', 'Subtitle / Sector', 'Kichwa kidogo / Sekta')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <input
              type="text"
              value={replaceWhatsapp}
              onChange={(e) => setReplaceWhatsapp(e.target.value)}
              placeholder="WhatsApp"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
            />
            <input
              type="url"
              value={replaceUrl}
              onChange={(e) => setReplaceUrl(e.target.value)}
              placeholder={tx(lang, 'Lien URL', 'Lien URL', 'URL Link', 'Kiungo cha URL')}
              className="w-full rounded-xl border border-slate-300 px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input type="date" value={replaceStart} onChange={(e) => setReplaceStart(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num" />
              <input type="date" value={replaceEnd} onChange={(e) => setReplaceEnd(e.target.value)} className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num" />
            </div>
            <label className="w-full rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50 font-bold">
              <Upload className="w-4 h-4 text-[#00C2A8]" />
              <span>
                {replaceLogo
                  ? tx(lang, 'Nouveau logo importé ✓', 'Logo ya sika ekoti ✓', 'New logo uploaded ✓', 'Nembo mpya imepakiwa ✓')
                  : tx(lang, 'Importer nouveau logo (optionnel)', 'Kotisa logo ya sika (optionnel)', 'Upload new logo (optional)', 'Pakia nembo mpya (hiari)')}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const url = await compressImageFile(f, 512, 0.85);
                  setReplaceLogo(url);
                }}
              />
            </label>
            <button type="submit" disabled={savingPartner} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
              {savingPartner
                ? tx(lang, 'Remplacement...', 'Ezali kokitisa...', 'Replacing...', 'Inabadilisha...')
                : tx(lang, 'REMPLACER MAINTENANT', 'KITISA SIKOYO', 'REPLACE NOW', 'BADILISHA SASA')}
            </button>
          </form>
        </div>
      )}

      {pendingBackupImport && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-extrabold text-base text-[#071A3E] flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
                {tx(lang, "Confirmer l'importation des données", 'Ndima bokotisi ya ba données', 'Confirm Data Import', 'Thibitisha Uingizaji wa Data')}
              </h3>
              <button type="button" onClick={() => setPendingBackupImport(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-slate-600 leading-relaxed">
              {tx(lang, 'Fichier sélectionné :', 'Fisyé eponami :', 'Selected file:', 'Faili iliyochaguliwa:')} <strong>{pendingBackupImport.fileName}</strong>. {tx(lang, "Voulez-vous restaurer ces données ? Aucune réinitialisation n'est effectuée sans votre confirmation :", 'Olingi kozongisa ba données oyo ? Eloko ekobongwana te soki ondima te :', 'Do you want to restore this data? No reset is performed without your confirmation:', 'Je, unataka kurejesha data hizi? Hakuna uwekaji upya utakaofanyika bila uthibitisho wako:')}
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 border border-slate-200 p-3 font-semibold text-[#071A3E]">
              <span>{tx(lang, 'Membres :', 'Basangani :', 'Members:', 'Wanachama:')} {pendingBackupImport.summary.users}</span>
              <span>{tx(lang, 'Experts / Vendeurs :', 'Ba Experts / Batekisi :', 'Experts / Sellers:', 'Wataalamu / Wauzaji:')} {pendingBackupImport.summary.providers}</span>
              <span>{tx(lang, 'Partenaires :', 'Bapartenaire :', 'Partners:', 'Washirika:')} {pendingBackupImport.summary.partners}</span>
              <span>{tx(lang, 'Campagnes Pub :', 'Bakampanye Pub :', 'Ad Campaigns:', 'Kampeni za Matangazo:')} {pendingBackupImport.summary.billboardAds}</span>
              <span>{tx(lang, 'Produits Marché :', 'Biloko ya Zando :', 'Market Products:', 'Bidhaa za Soko:')} {pendingBackupImport.summary.materials}</span>
              <span>{tx(lang, 'Devis :', 'Ba Devis :', 'Quotes:', 'Nukuu:')} {pendingBackupImport.summary.quotes}</span>
              <span>{tx(lang, 'Factures :', 'Ba Factures :', 'Invoices:', 'Ankara:')} {pendingBackupImport.summary.invoices}</span>
              <span>{tx(lang, 'Demandes :', 'Basenga :', 'Requests:', 'Maombi:')} {pendingBackupImport.summary.problemRequests}</span>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingBackupImport(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
              >
                {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
              </button>
              <button
                type="button"
                disabled={importingBackup}
                onClick={() => void handleConfirmBackupImport()}
                className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
              >
                {importingBackup
                  ? tx(lang, 'Restauration...', 'Ezali kozongisa...', 'Restoring...', 'Inarejesha...')
                  : tx(lang, 'Confirmer et Importer', 'Ndima mpe Kotisa', 'Confirm & Import', 'Thibitisha na Ingiza')}
              </button>
            </div>
          </div>
        </div>
      )}
      {showCreateMemberModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateAndActivateMember}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-3 border-2 border-[#071A3E] text-xs shadow-2xl max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display font-extrabold text-base text-[#071A3E]">
                  [ {tx(lang, 'CRÉER UN COMPTE POUR LUI', 'SALELA YE COMPTE', 'CREATE ACCOUNT FOR MEMBER')} ]
                </h3>
                <p className="text-[11px] text-slate-600">
                  {tx(lang, 'Création + activation immédiate du profil en CDF', 'Kosala mpe kofungola mbala moko', 'Create & activate CDF profile immediately')}
                </p>
              </div>
              <button type="button" onClick={() => setShowCreateMemberModal(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Nom complet *', 'Kombo *', 'Full name *')}</label>
                <input
                  type="text"
                  required
                  value={createMemName}
                  onChange={(e) => setCreateMemName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Téléphone WhatsApp *', 'Telefone *', 'Phone *')}</label>
                <input
                  type="tel"
                  required
                  value={createMemPhone}
                  onChange={(e) => setCreateMemPhone(e.target.value)}
                  placeholder="+243 ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Type de profil', 'Lolenge ya profil', 'Profile Type')}</label>
                <select
                  value={createMemAccountCat}
                  onChange={(e) => {
                    const nextCat = e.target.value as AccountCategory;
                    setCreateMemAccountCat(nextCat);
                    setCreateMemRole(nextCat === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE');
                    const p = getCategoryPriceForProfile(data?.subscriptionConfig, nextCat, createMemCatCode);
                    setCreateMemAmountCdf(String(p));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="EXPERT">Expert</option>
                  <option value="VENDEUR">Vendeur</option>
                  <option value="FOURNISSEUR">Fournisseur</option>
                  <option value="ENTREPRISE">Entreprise</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Métier / Spécialité', 'Mosala', 'Profession / Trade')}</label>
                <input
                  type="text"
                  value={createMemProfession}
                  onChange={(e) => setCreateMemProfession(e.target.value)}
                  placeholder="Ex: Plombier, Quincaillerie..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Province</label>
                <select
                  value={createMemProvince}
                  onChange={(e) => {
                    setCreateMemProvince(e.target.value);
                    setCreateMemCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Commune / Ville', 'Komini / Engumba', 'Municipality / City')}</label>
                <input
                  type="text"
                  value={createMemCommune}
                  onChange={(e) => setCreateMemCommune(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Catégorie', 'Catégorie', 'Plan')}</label>
                <select
                  value={createMemCatCode}
                  onChange={(e) => {
                    const nextCode = e.target.value as SubscriptionCategoryCode;
                    setCreateMemCatCode(nextCode);
                    const p = getCategoryPriceForProfile(data?.subscriptionConfig, createMemAccountCat, nextCode);
                    setCreateMemAmountCdf(String(p));
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  {CATEGORY_CODES.map((c) => (
                    <option key={c} value={c}>{SUBSCRIPTION_CATEGORIES[c].fullLabel}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Opérateur', 'Opérateur', 'Operator')}</label>
                <select
                  value={createMemOperator}
                  onChange={(e) => setCreateMemOperator(e.target.value as PaymentOperator)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="M-Pesa">Vodacom M-Pesa</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Airtel Money">Airtel Money</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">{tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF')}</label>
                <input
                  type="number"
                  min={500}
                  required
                  value={createMemAmountCdf}
                  onChange={(e) => setCreateMemAmountCdf(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Référence paiement (optionnel)', 'Referansi ya lifuti (optionnel)', 'Payment reference (optional)')}
              </label>
              <input
                type="text"
                value={createMemTxRef}
                onChange={(e) => setCreateMemTxRef(e.target.value)}
                placeholder="Ex: DL156RYIX6L (ou auto-généré)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num uppercase"
              />
            </div>

            <button
              type="submit"
              disabled={creatingMember}
              className="w-full py-3 rounded-xl bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] font-extrabold disabled:opacity-60"
            >
              {creatingMember
                ? tx(lang, 'Création & Activation...', 'Ezali kosala...', 'Creating & Activating...')
                : `[ ${tx(lang, 'ACTIVER SON COMPTE', 'FUNGOLA COMPTE NA YE', 'ACTIVATE ACCOUNT')} ]`}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
