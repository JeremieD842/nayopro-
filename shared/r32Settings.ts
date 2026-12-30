import type { CategoryPriceMatrix } from '../src/types.ts';

export const R32_OFFICIAL_SLOGAN_DEFAULT = "L'EXPERTISE SANS FRONTIÈRES";
export const R32_JOURNAL_COLLECTION = 'journal_admin_r32';
export const R32_PARAMETRES_COLLECTION = 'parametres';

export type R32SettingKey =
  | 'taux'
  | 'pricing_rates'
  | 'global_message'
  | 'bande_annonces'
  | 'slogan_defilant'
  | 'maintenance_standby'
  | 'panneau_etat'
  | 'partenaires_config'
  | 'inscriptions_config'
  | 'assistant_config'
  | 'site_settings'
  | 'app_settings'
  | 'ciel_ouvert'
  | 'fetes_annonces';

export interface R32SloganConfig {
  id: 'slogan_defilant';
  slogan: string;
  updatedAt: string;
  updatedBy: string;
}

export interface R32TauxConfig {
  id: 'taux';
  usdToCdf: number;
  eurToCdf: number;
  updatedAt: string;
  updatedBy: string;
}

export interface R32GlobalMessageConfig {
  id: 'global_message';
  title: string;
  subtitle: string;
  enabled: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface R32BroadcastItem {
  id: string;
  message: string;
  sender: string;
  createdAt: string;
}

export interface R32BandeAnnoncesConfig {
  id: 'bande_annonces';
  latestMessage: string;
  items: R32BroadcastItem[];
  updatedAt: string;
  updatedBy: string;
}

export interface R32TvConfig {
  headline: string;
  tickerText: string;
  standbySeconds: number;
  autoPlayVideos: boolean;
  showSubscriptionsBar: boolean;
}

export interface R32MaintenanceStandbyConfig {
  id: 'maintenance_standby';
  maintenanceEnabled: boolean;
  maintenanceMessage: string;
  standbyEnabled: boolean;
  temps_veille_secondes: number;
  tvConfig: R32TvConfig;
  updatedAt: string;
  updatedBy: string;
}

export interface R32PanneauEtatConfig {
  id: 'panneau_etat';
  enabled: boolean;
  pauseMessage: string;
  updatedAt: string;
  updatedBy: string;
}

export interface R32PartenairesConfig {
  id: 'partenaires_config';
  bannerEnabled: boolean;
  pauseMessage: string;
  updatedAt: string;
  updatedBy: string;
}

export interface R32InscriptionsConfig {
  id: 'inscriptions_config';
  clientsEnabled: boolean;
  expertsEnabled: boolean;
  vendorsEnabled: boolean;
  suppliersEnabled: boolean;
  companiesEnabled: boolean;
  requireAdminApproval: boolean;
  closedMessage: string;
  updatedAt: string;
  updatedBy: string;
}

export interface R32AssistantConfig {
  id: 'assistant_config';
  enabled: boolean;
  welcomeMessage: string;
  handoffWhatsappEnabled: boolean;
  strictSecurityGuardEnabled: boolean;
  updatedAt: string;
  updatedBy: string;
}

export interface R32PricingRatesConfig {
  id: 'pricing_rates';
  categoryPricing?: CategoryPriceMatrix;
  usdToCdf: number;
  eurToCdf: number;
  freeUntilJanuary: boolean;
  mpesaNumber: string;
  mpesaName: string;
  updatedAt: string;
  updatedBy: string;
}

export type R32FestiveEventType = 'NOEL' | 'NOUVEL_AN' | 'ANNIVERSAIRE' | 'ANNONCE_SIMPLE';
export type R32FestiveColorTheme = 'BLEU_NAYOPRO' | 'ROUGE_NOEL' | 'OR_NOUVEL_AN' | 'VERT';

export interface R32FetesAnnoncesConfig {
  id: 'fetes_annonces';
  enabled: boolean;
  text: string;
  type: R32FestiveEventType;
  color: R32FestiveColorTheme;
  updatedAt: string;
  updatedBy?: string;
}

export interface R32SettingsMetaEntry {
  exists: boolean;
  source: 'firestore' | 'fallback_not_found' | 'fallback_error';
}

export interface R32SettingsBundle {
  taux: R32TauxConfig;
  pricing_rates: R32PricingRatesConfig;
  global_message: R32GlobalMessageConfig;
  bande_annonces: R32BandeAnnoncesConfig;
  slogan_defilant: R32SloganConfig;
  maintenance_standby: R32MaintenanceStandbyConfig;
  panneau_etat: R32PanneauEtatConfig;
  partenaires_config: R32PartenairesConfig;
  inscriptions_config: R32InscriptionsConfig;
  assistant_config: R32AssistantConfig;
  fetes_annonces?: R32FetesAnnoncesConfig;
  loadedAtIso: string;
  meta: Record<string, R32SettingsMetaEntry>;
}

export interface R32AuditJournalEntry {
  id: string;
  settingKey: string;
  settingLabel: string;
  firestorePath: string;
  oldValue: string;
  newValue: string;
  actorEmail: string;
  actorUid: string;
  actorName: string;
  kinshasaTime: string;
  createdAtIso: string;
  source?: string;
}

export function formatKinshasaTimestampLabel(dateInput: Date | string | number = new Date()): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    const formatted = new Intl.DateTimeFormat('fr-CD', {
      timeZone: 'Africa/Kinshasa',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(validDate);
    return `${formatted} (Kinshasa)`;
  } catch {
    return `${validDate.toISOString()} (Kinshasa)`;
  }
}

export function formatKinshasaClockOnly(dateInput: Date | string | number = new Date()): string {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  const validDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    const formatted = new Intl.DateTimeFormat('fr-CD', {
      timeZone: 'Africa/Kinshasa',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(validDate);
    return `${formatted} (heure Kinshasa)`;
  } catch {
    return `${validDate.toISOString().slice(11, 19)} (heure Kinshasa)`;
  }
}

export function buildDefaultR32SloganConfig(): R32SloganConfig {
  return {
    id: 'slogan_defilant',
    slogan: R32_OFFICIAL_SLOGAN_DEFAULT,
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32TauxConfig(): R32TauxConfig {
  return {
    id: 'taux',
    usdToCdf: 2300,
    eurToCdf: 2650,
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32GlobalMessageConfig(): R32GlobalMessageConfig {
  return {
    id: 'global_message',
    title: "Période gratuite jusqu'en Janvier",
    subtitle: 'Inscription gratuite - Abonnement payant à partir de Janvier',
    enabled: false,
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32BandeAnnoncesConfig(): R32BandeAnnoncesConfig {
  return {
    id: 'bande_annonces',
    latestMessage: '',
    items: [],
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32MaintenanceStandbyConfig(): R32MaintenanceStandbyConfig {
  return {
    id: 'maintenance_standby',
    maintenanceEnabled: false,
    maintenanceMessage: 'Maintenance technique NAYOpro en cours. Nous revenons dans quelques instants.',
    standbyEnabled: true,
    temps_veille_secondes: 30,
    tvConfig: {
      headline: 'NAYO PRO TV',
      tickerText: "Bienvenue sur NAYOpro · L'expertise sans frontières · Service Client +243 82 13 38 794",
      standbySeconds: 30,
      autoPlayVideos: true,
      showSubscriptionsBar: true,
    },
    updatedAt: '',
    updatedBy: '',
  };
}

export function stripLiveKinshasaHeadline(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/\s*[—–·|\-]\s*en\s+direct\s+de\s+kinshasa\b/gi, '')
    .replace(/\ben\s+direct\s+de\s+kinshasa\b/gi, '')
    .trim();
  return cleaned || 'NAYO PRO TV';
}

export function buildDefaultR32PanneauEtatConfig(): R32PanneauEtatConfig {
  return {
    id: 'panneau_etat',
    enabled: true,
    pauseMessage: 'Le panneau publicitaire est momentanément en pause par l’administration.',
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32PartenairesConfig(): R32PartenairesConfig {
  return {
    id: 'partenaires_config',
    bannerEnabled: true,
    pauseMessage: 'La bannière partenaires est momentanément masquée par l’administration.',
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32InscriptionsConfig(): R32InscriptionsConfig {
  return {
    id: 'inscriptions_config',
    clientsEnabled: true,
    expertsEnabled: true,
    vendorsEnabled: true,
    suppliersEnabled: true,
    companiesEnabled: true,
    requireAdminApproval: false,
    closedMessage: 'Les inscriptions sont temporairement suspendues par l’administration NAYOpro.',
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32AssistantConfig(): R32AssistantConfig {
  return {
    id: 'assistant_config',
    enabled: true,
    welcomeMessage:
      "Bonjour ! Je peux t'aider sur : inscription, paiements, bibliothèque, vendeurs, experts et marchés. Pour tout montant, consulte la bande d'annonces actualisée et les tarifs affichés dans l'application.",
    handoffWhatsappEnabled: true,
    strictSecurityGuardEnabled: true,
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32PricingRatesConfig(): R32PricingRatesConfig {
  return {
    id: 'pricing_rates',
    usdToCdf: 2300,
    eurToCdf: 2650,
    freeUntilJanuary: false,
    mpesaNumber: '+243 82 13 38 794',
    mpesaName: 'GADI EZRA',
    updatedAt: '',
    updatedBy: '',
  };
}

export function buildDefaultR32FetesAnnoncesConfig(): R32FetesAnnoncesConfig {
  return {
    id: 'fetes_annonces',
    enabled: false,
    text: '',
    type: 'ANNONCE_SIMPLE',
    color: 'BLEU_NAYOPRO',
    updatedAt: '',
    updatedBy: '',
  };
}

export function normalizeR32SloganConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32SloganConfig
): R32SloganConfig {
  const base = fallback || buildDefaultR32SloganConfig();
  if (!raw) return base;
  const slogan = typeof raw.slogan === 'string' && raw.slogan.trim() ? raw.slogan.trim().slice(0, 180) : base.slogan;
  return {
    id: 'slogan_defilant',
    slogan,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32TauxConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32TauxConfig
): R32TauxConfig {
  const base = fallback || buildDefaultR32TauxConfig();
  if (!raw) return base;
  const usdRaw = Number(raw.usdToCdf ?? raw.tauxUSD);
  const eurRaw = Number(raw.eurToCdf ?? raw.tauxEUR);
  return {
    id: 'taux',
    usdToCdf: Number.isFinite(usdRaw) && usdRaw >= 100 && usdRaw <= 1_000_000 ? Math.round(usdRaw) : base.usdToCdf,
    eurToCdf: Number.isFinite(eurRaw) && eurRaw >= 100 && eurRaw <= 1_000_000 ? Math.round(eurRaw) : base.eurToCdf,
    updatedAt:
      typeof raw.updatedAtIso === 'string'
        ? raw.updatedAtIso
        : typeof raw.updatedAt === 'string'
          ? raw.updatedAt
          : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32GlobalMessageConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32GlobalMessageConfig
): R32GlobalMessageConfig {
  const base = fallback || buildDefaultR32GlobalMessageConfig();
  if (!raw) return base;
  return {
    id: 'global_message',
    title: typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : base.title,
    subtitle: typeof raw.subtitle === 'string' ? raw.subtitle.trim().slice(0, 400) : base.subtitle,
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    updatedAt:
      typeof raw.updatedAtIso === 'string'
        ? raw.updatedAtIso
        : typeof raw.updatedAt === 'string'
          ? raw.updatedAt
          : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32BandeAnnoncesConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32BandeAnnoncesConfig
): R32BandeAnnoncesConfig {
  const base = fallback || buildDefaultR32BandeAnnoncesConfig();
  if (!raw) return base;
  const rawItems = Array.isArray(raw.items) ? raw.items : base.items;
  const items: R32BroadcastItem[] = rawItems
    .filter((entry): entry is Record<string, unknown> => Boolean(entry) && typeof entry === 'object')
    .map((entry) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim().slice(0, 80) : `bc_${Date.now()}`,
      message: typeof entry.message === 'string' ? entry.message.trim().slice(0, 1500) : '',
      sender: typeof entry.sender === 'string' && entry.sender.trim() ? entry.sender.trim().slice(0, 120) : 'Boss NAYOpro',
      createdAt: typeof entry.createdAt === 'string' ? entry.createdAt : new Date().toISOString(),
    }))
    .filter((item) => item.message.length > 0)
    .slice(0, 30);
  const latestMessage =
    typeof raw.latestMessage === 'string' && raw.latestMessage.trim()
      ? raw.latestMessage.trim().slice(0, 1500)
      : items[0]?.message || base.latestMessage;
  return {
    id: 'bande_annonces',
    latestMessage,
    items,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32MaintenanceStandbyConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32MaintenanceStandbyConfig
): R32MaintenanceStandbyConfig {
  const base = fallback || buildDefaultR32MaintenanceStandbyConfig();
  if (!raw) return base;
  const rawTv = (raw.tvConfig && typeof raw.tvConfig === 'object' ? raw.tvConfig : {}) as Record<string, unknown>;
  const secCandidate = Number(
    raw.temps_veille_secondes ?? rawTv.standbySeconds ?? base.temps_veille_secondes
  );
  const tempsVeille =
    Number.isFinite(secCandidate) && secCandidate >= 10 && secCandidate <= 3600
      ? Math.round(secCandidate)
      : base.temps_veille_secondes;

  const tvSecondsCandidate = Number(rawTv.standbySeconds ?? tempsVeille);
  const tvSeconds =
    Number.isFinite(tvSecondsCandidate) && tvSecondsCandidate >= 10 && tvSecondsCandidate <= 3600
      ? Math.round(tvSecondsCandidate)
      : tempsVeille;

  return {
    id: 'maintenance_standby',
    maintenanceEnabled:
      typeof raw.maintenanceEnabled === 'boolean' ? raw.maintenanceEnabled : base.maintenanceEnabled,
    maintenanceMessage:
      typeof raw.maintenanceMessage === 'string' && raw.maintenanceMessage.trim()
        ? raw.maintenanceMessage.trim().slice(0, 500)
        : base.maintenanceMessage,
    standbyEnabled: typeof raw.standbyEnabled === 'boolean' ? raw.standbyEnabled : base.standbyEnabled,
    temps_veille_secondes: tempsVeille,
    tvConfig: {
      headline: stripLiveKinshasaHeadline(
        typeof rawTv.headline === 'string' && rawTv.headline.trim()
          ? rawTv.headline.trim().slice(0, 160)
          : base.tvConfig.headline
      ),
      tickerText:
        typeof rawTv.tickerText === 'string' && rawTv.tickerText.trim()
          ? rawTv.tickerText.trim().slice(0, 400)
          : base.tvConfig.tickerText,
      standbySeconds: tvSeconds,
      autoPlayVideos:
        typeof rawTv.autoPlayVideos === 'boolean' ? rawTv.autoPlayVideos : base.tvConfig.autoPlayVideos,
      showSubscriptionsBar:
        typeof rawTv.showSubscriptionsBar === 'boolean'
          ? rawTv.showSubscriptionsBar
          : base.tvConfig.showSubscriptionsBar,
    },
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32PanneauEtatConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32PanneauEtatConfig
): R32PanneauEtatConfig {
  const base = fallback || buildDefaultR32PanneauEtatConfig();
  if (!raw) return base;
  return {
    id: 'panneau_etat',
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    pauseMessage:
      typeof raw.pauseMessage === 'string' && raw.pauseMessage.trim()
        ? raw.pauseMessage.trim().slice(0, 400)
        : base.pauseMessage,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32PartenairesConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32PartenairesConfig
): R32PartenairesConfig {
  const base = fallback || buildDefaultR32PartenairesConfig();
  if (!raw) return base;
  return {
    id: 'partenaires_config',
    bannerEnabled:
      typeof raw.bannerEnabled === 'boolean'
        ? raw.bannerEnabled
        : typeof raw.enabled === 'boolean'
          ? raw.enabled
          : base.bannerEnabled,
    pauseMessage:
      typeof raw.pauseMessage === 'string' && raw.pauseMessage.trim()
        ? raw.pauseMessage.trim().slice(0, 400)
        : base.pauseMessage,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32InscriptionsConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32InscriptionsConfig
): R32InscriptionsConfig {
  const base = fallback || buildDefaultR32InscriptionsConfig();
  if (!raw) return base;
  return {
    id: 'inscriptions_config',
    clientsEnabled: typeof raw.clientsEnabled === 'boolean' ? raw.clientsEnabled : base.clientsEnabled,
    expertsEnabled: typeof raw.expertsEnabled === 'boolean' ? raw.expertsEnabled : base.expertsEnabled,
    vendorsEnabled: typeof raw.vendorsEnabled === 'boolean' ? raw.vendorsEnabled : base.vendorsEnabled,
    suppliersEnabled: typeof raw.suppliersEnabled === 'boolean' ? raw.suppliersEnabled : base.suppliersEnabled,
    companiesEnabled: typeof raw.companiesEnabled === 'boolean' ? raw.companiesEnabled : base.companiesEnabled,
    requireAdminApproval:
      typeof raw.requireAdminApproval === 'boolean' ? raw.requireAdminApproval : base.requireAdminApproval,
    closedMessage:
      typeof raw.closedMessage === 'string' && raw.closedMessage.trim()
        ? raw.closedMessage.trim().slice(0, 400)
        : base.closedMessage,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32AssistantConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32AssistantConfig
): R32AssistantConfig {
  const base = fallback || buildDefaultR32AssistantConfig();
  if (!raw) return base;
  return {
    id: 'assistant_config',
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    welcomeMessage:
      typeof raw.welcomeMessage === 'string' && raw.welcomeMessage.trim()
        ? raw.welcomeMessage.trim().slice(0, 600)
        : base.welcomeMessage,
    handoffWhatsappEnabled:
      typeof raw.handoffWhatsappEnabled === 'boolean' ? raw.handoffWhatsappEnabled : base.handoffWhatsappEnabled,
    strictSecurityGuardEnabled:
      typeof raw.strictSecurityGuardEnabled === 'boolean'
        ? raw.strictSecurityGuardEnabled
        : base.strictSecurityGuardEnabled,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function normalizeR32PricingRatesConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32PricingRatesConfig
): R32PricingRatesConfig {
  const base = fallback || buildDefaultR32PricingRatesConfig();
  if (!raw) return base;
  const usdRaw = Number(raw.usdToCdf);
  const eurRaw = Number(raw.eurToCdf);
  return {
    id: 'pricing_rates',
    ...(raw.categoryPricing && typeof raw.categoryPricing === 'object'
      ? { categoryPricing: raw.categoryPricing as CategoryPriceMatrix }
      : base.categoryPricing
        ? { categoryPricing: base.categoryPricing }
        : {}),
    usdToCdf: Number.isFinite(usdRaw) && usdRaw >= 100 && usdRaw <= 1_000_000 ? Math.round(usdRaw) : base.usdToCdf,
    eurToCdf: Number.isFinite(eurRaw) && eurRaw >= 100 && eurRaw <= 1_000_000 ? Math.round(eurRaw) : base.eurToCdf,
    freeUntilJanuary: typeof raw.freeUntilJanuary === 'boolean' ? raw.freeUntilJanuary : base.freeUntilJanuary,
    mpesaNumber:
      typeof raw.mpesaNumber === 'string' && raw.mpesaNumber.trim()
        ? raw.mpesaNumber.trim().slice(0, 40)
        : base.mpesaNumber,
    mpesaName:
      typeof raw.mpesaName === 'string' && raw.mpesaName.trim()
        ? raw.mpesaName.trim().slice(0, 80)
        : base.mpesaName,
    updatedAt:
      typeof raw.updatedAtIso === 'string'
        ? raw.updatedAtIso
        : typeof raw.updatedAt === 'string'
          ? raw.updatedAt
          : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

const VALID_R32_FESTIVE_TYPES: R32FestiveEventType[] = ['NOEL', 'NOUVEL_AN', 'ANNIVERSAIRE', 'ANNONCE_SIMPLE'];
const VALID_R32_FESTIVE_COLORS: R32FestiveColorTheme[] = ['BLEU_NAYOPRO', 'ROUGE_NOEL', 'OR_NOUVEL_AN', 'VERT'];

export function normalizeR32FetesAnnoncesConfig(
  raw: Record<string, unknown> | null | undefined,
  fallback?: R32FetesAnnoncesConfig
): R32FetesAnnoncesConfig {
  const base = fallback || buildDefaultR32FetesAnnoncesConfig();
  if (!raw) return base;
  const rawType = String(raw.type || base.type) as R32FestiveEventType;
  const rawColor = String(raw.color || base.color) as R32FestiveColorTheme;
  return {
    id: 'fetes_annonces',
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    text: typeof raw.text === 'string' ? raw.text.trim().slice(0, 200) : base.text,
    type: VALID_R32_FESTIVE_TYPES.includes(rawType) ? rawType : 'ANNONCE_SIMPLE',
    color: VALID_R32_FESTIVE_COLORS.includes(rawColor) ? rawColor : 'BLEU_NAYOPRO',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    updatedBy: typeof raw.updatedBy === 'string' ? raw.updatedBy : base.updatedBy,
  };
}

export function isRegistrationRoleAllowed(
  cfg: R32InscriptionsConfig | null | undefined,
  roleRaw: string
): { allowed: boolean; message: string } {
  if (!cfg) return { allowed: true, message: '' };
  const role = String(roleRaw || 'CLIENT').trim().toUpperCase();
  if (role === 'ADMIN') return { allowed: true, message: '' };
  let allowed = true;
  if (role === 'CLIENT') allowed = cfg.clientsEnabled !== false;
  else if (role === 'EXPERT' || role === 'PRESTATAIRE') allowed = cfg.expertsEnabled !== false;
  else if (role === 'VENDEUR') allowed = cfg.vendorsEnabled !== false;
  else if (role === 'FOURNISSEUR') allowed = cfg.suppliersEnabled !== false;
  else if (role === 'ENTREPRISE') allowed = cfg.companiesEnabled !== false;
  return {
    allowed,
    message: allowed
      ? ''
      : cfg.closedMessage || 'Les inscriptions pour cette catégorie sont temporairement fermées par l’administration NAYOpro.',
  };
}
