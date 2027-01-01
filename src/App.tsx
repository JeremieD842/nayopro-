// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, ShieldAlert, X } from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard.tsx';
import { BibliothequeView } from './components/BibliothequeView.tsx';
import { CommunauteView } from './components/CommunauteView.tsx';
import { AdminBibliothequePanel } from './components/AdminBibliothequePanel.tsx';
import { type AdminEmbeddedSitePage } from './components/FounderAdminPanel.tsx';
import { AdminLoginPage } from './components/AdminLoginPage.tsx';
import { AuthBottomDrawer } from './components/AuthBottomDrawer.tsx';
import { IncompletePhoneFixModal } from './components/IncompletePhoneFixModal.tsx';
import { needsIncompletePhoneFix } from '../shared/phoneValidation.ts';
import { CompaniesView } from './components/CompaniesView.tsx';
import { ConditionsPage } from './components/ConditionsPage.tsx';
import { ContactView } from './components/ContactView.tsx';
import { ConversationModal } from './components/ConversationModal.tsx';
import { DepartmentsServicesBrowser } from './components/DepartmentsServicesBrowser.tsx';
import {
  AboutDrawerView,
  EspaceProLandingView,
  HelpDrawerView,
  PrivacyDrawerView,
  SettingsDrawerView,
} from './components/DrawerViews.tsx';
import { EspaceNayoView } from './components/EspaceNayoView.tsx';
import { ExpertDetailModal } from './components/ExpertDetailModal.tsx';
import { ExpertsView, type ExpertMarketProduct } from './components/ExpertsView.tsx';
import { CielOuvertMarketView } from './components/CielOuvertMarketView.tsx';
import { HomeView } from './components/HomeView.tsx';
import { IntroIconSplash } from './components/IntroIconSplash.tsx';
import { InvoiceVerifyView } from './components/InvoiceVerifyView.tsx';
import { JobsView } from './components/JobsView.tsx';
import { MarketView } from './components/MarketView.tsx';
import { NayoAssistantChat } from './components/NayoAssistantChat.tsx';
import { NayoLivingLogo } from './components/NayoLivingLogo.tsx';
import { NayoWaveSlogan } from './components/NayoWaveSlogan.tsx';
import { NayoWalletDebtModule } from './components/NayoWalletDebtModule.tsx';
import { AdminBottomBar, BottomNav, Footer, TopBar, type MainTab } from './components/NavigationShell.tsx';
import { OrdersView } from './components/OrdersView.tsx';
import { ProblemPhotoModal } from './components/ProblemPhotoModal.tsx';
import { ProfileAuthView, type UpgradeMode } from './components/ProfileAuthView.tsx';
import { EmployeeWorkspaceView } from './components/EmployeeWorkspaceView.tsx';
import { ProviderCompanyDashboard } from './components/ProviderCompanyDashboard.tsx';
import { QuoteFlowModal } from './components/QuoteFlowModal.tsx';
import { SosModal } from './components/SosModal.tsx';
import { StandbyScreensaver } from './components/StandbyScreensaver.tsx';
import { StripeReturnPage } from './components/StripeReturnPage.tsx';
import { SubscriptionPage } from './components/SubscriptionPage.tsx';
import { SubscriptionTickerBanner } from './components/SubscriptionTickerBanner.tsx';
import {
  INITIAL_DEPARTMENTS,
  INITIAL_SITE_SETTINGS,
  INITIAL_SUBSCRIPTION_CONFIG,
} from './data/kinshasaData.ts';
import { onAuthStateChanged } from 'firebase/auth';
import {
  ADMIN_SESSION_TTL_MS,
  api,
  clearSavedAdminSession,
  clearSavedEmployeeSession,
  getAuthToken,
  getClientPreviewToken,
  getSavedAdminSession,
  getSavedEmployeeSession,
  isClientPreviewUser,
  refreshSavedAdminSessionToken,
  saveAdminSession,
  setAuthToken,
  setClientPreviewToken,
  setEmployeeAuthToken,
} from './lib/api.ts';
import {
  fetchEspacePostsFromFirestore,
  filterRealPublicItems,
  loadLastKnownRealPublications,
  mergePreserveRealOnEmptyOrError,
  saveLastKnownRealPublications,
} from './lib/publicationsResilience.ts';
import {
  getSavedAdminEmbeddedPage,
  saveAdminEmbeddedPage,
  startAppAutoUpdateWatcher,
} from './lib/appAutoUpdate.ts';
import { firebaseAuth, isFirebaseAdminSignedIn, isFounderAdminEmail, signOutFirebaseAdmin, testConnection } from './lib/firebase.ts';
import {
  CurrencyProvider,
  DEFAULT_EXCHANGE_RATES,
  DEFAULT_MAX_PRICE_FILTER,
  resolveSubscriptionConfig,
  useCurrency,
} from './lib/currency.tsx';
import { CountryLanguageProvider, useCountryLanguage } from './lib/countryLanguageContext.tsx';
import { CountryLanguageEntryModal } from './components/CountryLanguageEntryModal.tsx';
import {
  APP_SITE_VERSION,
  DEFAULT_PUB_ZONE_PRICING,
  DEFAULT_VEILLE_SECONDS,
  deleteBillboardAdOnline,
  fetchAppSettingsDocOnline,
  fetchDepartmentsOnline,
  fetchExchangeRatesOnline,
  fetchOnlineEntreprises,
  fetchOnlinePublicCatalogFromServer,
  fetchGlobalMessageOnline,
  fetchPaymentNumbersOnline,
  fetchPricingRatesOnline,
  fetchPubZonePricingOnline,
  fetchRuntimeConfigOnline,
  fetchSiteSettingsOnline,
  getLocallyDeletedAdIds,
  markAdIdLocallyDeleted,
  recordVisitorVisit,
  saveDemandeOnline,
  subscribeAppSettingsDocOnline,
  subscribeCvsPaginated,
  subscribeDepartmentsOnline,
  subscribeExchangeRatesOnline,
  subscribeExpertsPaginated,
  subscribeOnlineBillboardAds,
  subscribePartnersCollectionOnline,
  subscribePaymentNumbersOnline,
  subscribePricingRatesOnline,
  subscribeProduitsMarchePaginated,
  subscribePubZonePricingOnline,
  subscribeGlobalMessageOnline,
  subscribeRuntimeConfigOnline,
  subscribeSiteSettingsOnline,
  syncServerDeletedAdIds,
  fetchCountryRestrictionsOnline,
  subscribeCountryRestrictionsOnline,
  type CountryRestrictionStatus,
  type SystemCatalogMeta,
} from './lib/firestoreSync.ts';
import {
  fetchPublicationsCommunaute,
  isCommunautePublicationPubliclyVisible,
} from './lib/communauteService.ts';
import { subscribePublishedCmsContents } from './lib/cmsService.ts';
import {
  isCielOuvertClientOpen,
  subscribeCielOuvertOnline,
} from './lib/cielOuvertSync.ts';
import { applyRemoteFestiveAnnouncementCache } from './lib/adminLiveBridge.ts';
import { subscribeR32AllLiveOnline } from './lib/r32SettingsSync.ts';
import type {
  R32AssistantConfig,
  R32BandeAnnoncesConfig,
  R32InscriptionsConfig,
  R32MaintenanceStandbyConfig,
  R32PanneauEtatConfig,
  R32PartenairesConfig,
} from '../shared/r32Settings.ts';
import type { GeoPoint } from './lib/geo.ts';
import { detectVisitorZoneSilent } from './lib/geoZone.ts';
import { tx, useLanguage } from './lib/i18n.tsx';
import { scrollToTargetId } from './lib/scrollFocus.ts';
import {
  isClientLoginPathname,
  isClientSignupPathname,
  isSecretAdminRouteActive,
} from './lib/security.ts';
import { playQuoteChime } from './lib/v5Assets.ts';
import type {
  AppLanguage,
  AppSettingsConfig,
  BillboardAd,
  BillboardZonePricing,
  CmsPublicContent,
  ConversationThread,
  CvItem,
  DepartmentItem,
  EmployeeSessionProfile,
  EspacePost,
  ExchangeRates,
  ExpertProfile,
  JobOffer,
  MachineryItem,
  MaterialItem,
  PartnerItem,
  Review,
  RuntimeVersionConfig,
  SiteSettings,
  SubscriptionConfig,
  UserAccount,
  VisitorGeoZone,
} from './types.ts';
import { WORLD_COUNTRIES } from './data/worldCountries.ts';

const COUNTRY_BLOCK_MESSAGES: Record<string, {
  totalTitle: string;
  totalBody: string;
  viewOnlyTitle: string;
  viewOnlyBody: string;
  viewOnlyBanner: string;
  closeLabel: string;
}> = {
  fr: {
    totalTitle: 'Service non disponible',
    totalBody: "Désolé, ce service n'est pas disponible dans votre pays",
    viewOnlyTitle: 'Mode consultation uniquement',
    viewOnlyBody: "Désolé, ce service n'est pas encore disponible dans votre pays",
    viewOnlyBanner: "Mode lecture seule : vous pouvez parcourir le site, mais l'inscription, les commandes, les achats et les messages ne sont pas encore disponibles dans votre pays.",
    closeLabel: 'Fermer',
  },
  en: {
    totalTitle: 'Service not available',
    totalBody: 'Sorry, this service is not available in your country',
    viewOnlyTitle: 'View-only mode',
    viewOnlyBody: 'Sorry, this service is not yet available in your country',
    viewOnlyBanner: 'View-only mode: you can browse the site, but sign-up, orders, purchases, and messages are not yet available in your country.',
    closeLabel: 'Close',
  },
  ln: {
    totalTitle: 'Mosala ezali te',
    totalBody: 'Bolimbisi, mosala oyo ezali te na ekolo na yo',
    viewOnlyTitle: 'Kotala kaka',
    viewOnlyBody: 'Bolimbisi, mosala oyo ezali naino te na ekolo na yo',
    viewOnlyBanner: 'Kotala kaka: okoki kotala site, kasi komikomisa, kosomba, kotinda message ezali naino te na ekolo na yo.',
    closeLabel: 'Kanga',
  },
  sw: {
    totalTitle: 'Huduma haipatikani',
    totalBody: 'Samahani, huduma hii haipatikani katika nchi yako',
    viewOnlyTitle: 'Hali ya kutazama tu',
    viewOnlyBody: 'Samahani, huduma hii bado haipatikani katika nchi yako',
    viewOnlyBanner: 'Hali ya kutazama tu: unaweza kuvinjari tovuti, lakini usajili, maagizo, manunuzi na ujumbe bado havipatikani katika nchi yako.',
    closeLabel: 'Funga',
  },
  pt: {
    totalTitle: 'Serviço indisponível',
    totalBody: 'Desculpe, este serviço não está disponível no seu país',
    viewOnlyTitle: 'Apenas visualização',
    viewOnlyBody: 'Desculpe, este serviço ainda não está disponível no seu país',
    viewOnlyBanner: 'Modo apenas visualização: pode navegar no site, mas registo, encomendas, compras e mensagens ainda não estão disponíveis no seu país.',
    closeLabel: 'Fechar',
  },
  es: {
    totalTitle: 'Servicio no disponible',
    totalBody: 'Lo sentimos, este servicio no está disponible en tu país',
    viewOnlyTitle: 'Solo visualización',
    viewOnlyBody: 'Lo sentimos, este servicio aún no está disponible en tu país',
    viewOnlyBanner: 'Modo solo lectura: puedes explorar el sitio, pero el registro, pedidos, compras y mensajes aún no están disponibles en tu país.',
    closeLabel: 'Cerrar',
  },
  zh: {
    totalTitle: '服务不可用',
    totalBody: '抱歉，此服务在您的国家/地区不可用',
    viewOnlyTitle: '仅限浏览',
    viewOnlyBody: '抱歉，此服务在您的国家/地区暂未开放',
    viewOnlyBanner: '仅限浏览模式：您可以浏览网站，但注册、下单、购买和发送消息在您的国家/地区暂未开放。',
    closeLabel: '关闭',
  },
  ar: {
    totalTitle: 'الخدمة غير متوفرة',
    totalBody: 'عذراً، هذه الخدمة غير متوفرة في بلدك',
    viewOnlyTitle: 'وضع العرض فقط',
    viewOnlyBody: 'عذراً، هذه الخدمة غير متاحة بعد في بلدك',
    viewOnlyBanner: 'وضع العرض فقط: يمكنك تصفح الموقع، لكن التسجيل والطلبات والشراء والرسائل غير متاحة بعد في بلدك.',
    closeLabel: 'إغلاق',
  },
};

function isHiddenAdminUrl(pathname?: string): boolean {
  if (typeof window === 'undefined') return false;
  return isSecretAdminRouteActive(pathname ?? window.location.pathname);
}

function isConditionsUrl(pathname?: string): boolean {
  if (typeof window === 'undefined') return false;
  return (pathname ?? window.location.pathname).toLowerCase().endsWith('/conditions-nayopro');
}

function isVerifyInvoiceUrl(pathname?: string): boolean {
  if (typeof window === 'undefined') return false;
  return (pathname ?? window.location.pathname).toLowerCase().endsWith('/verifier-facture');
}

function isStripeReturnUrl(pathname?: string, search?: string): boolean {
  if (typeof window === 'undefined') return false;
  const cleanPath = (pathname ?? window.location.pathname).toLowerCase().replace(/\/+$/, '');
  if (cleanPath.endsWith('/paiement-stripe')) return true;
  const sp = new URLSearchParams(search ?? window.location.search);
  return sp.has('stripe_status') || (sp.has('status') && sp.has('session_id'));
}

interface SosContext {
  counterpartName?: string;
  counterpartMatricule?: string;
  counterpartPhone?: string;
  service?: string;
  quoteOrInvoiceRef?: string;
  conversationId?: string;
}

interface AppContentProps {
  exchangeRates: ExchangeRates;
  onRatesUpdated: (rates: ExchangeRates) => void;
}

function AppContent({ exchangeRates, onRatesUpdated }: AppContentProps) {
  const { lang, setLang, tr, syncAdminLanguageConfig } = useLanguage();
  const { currency } = useCurrency();
  const { country, detectedCountryCode } = useCountryLanguage();
  const [countryStatuses, setCountryStatuses] = useState<Record<string, CountryRestrictionStatus>>({});
  const [serverDetectedCountryCode, setServerDetectedCountryCode] = useState<string | null>(null);
  const [viewOnlyBlockedOpen, setViewOnlyBlockedOpen] = useState(false);
  const isViewOnlyRef = useRef(false);

  useEffect(() => {
    let active = true;
    const loadFromServer = () => {
      api
        .getPublicCountryAccess()
        .then((res) => {
          if (!active || !res) return;
          if (typeof res.detectedCountryCode === 'string' && res.detectedCountryCode.trim()) {
            setServerDetectedCountryCode(res.detectedCountryCode.trim().toUpperCase());
          }
          if (res.countryStatuses && typeof res.countryStatuses === 'object') {
            setCountryStatuses((prev) => ({
              ...prev,
              ...res.countryStatuses,
            }));
          }
        })
        .catch(() => {});
    };

    loadFromServer();
    fetchCountryRestrictionsOnline()
      .then((statuses) => {
        if (!active || !statuses) return;
        setCountryStatuses((prev) => ({ ...prev, ...statuses }));
      })
      .catch(() => {});

    const unsub = subscribeCountryRestrictionsOnline((statuses) => {
      if (!active || !statuses) return;
      setCountryStatuses(statuses);
    });

    const onUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<Record<string, CountryRestrictionStatus> | undefined>).detail;
      if (detail && typeof detail === 'object') {
        setCountryStatuses(detail);
      } else {
        loadFromServer();
      }
    };
    window.addEventListener('nayopro_country_restrictions_updated', onUpdated);

    return () => {
      active = false;
      if (unsub) unsub();
      window.removeEventListener('nayopro_country_restrictions_updated', onUpdated);
    };
  }, []);

  const onlineFlagsRef = useRef<SystemCatalogMeta>({
    adsSynced: false,
    partnersSynced: false,
    providersSynced: false,
    materialsSynced: false,
    subscribersSynced: false,
  });
  const firestoreAdsLiveRef = useRef(false);
  const visitRecordedRef = useRef(false);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState<boolean>(() => Boolean(firebaseAuth.currentUser));
  const [firestoreReachable, setFirestoreReachable] = useState<boolean>(false);
  const [currentPathname, setCurrentPathname] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
  const [activeTab, setActiveTab] = useState<MainTab>(() => {
    if (typeof window === 'undefined') return 'home';
    if (isHiddenAdminUrl(window.location.pathname)) return 'home';
    if (isConditionsUrl(window.location.pathname)) return 'conditions';
    if (isVerifyInvoiceUrl(window.location.pathname)) return 'verify-invoice';
    if (isStripeReturnUrl(window.location.pathname, window.location.search)) return 'stripe-return';
    if (isClientLoginPathname(window.location.pathname) || isClientSignupPathname(window.location.pathname)) {
      return 'profile';
    }
    return 'home';
  });
  const [departments, setDepartments] = useState<DepartmentItem[]>(INITIAL_DEPARTMENTS);
  // RÈGLE 18 : Ne jamais pré-remplir avec des données d'exemple ; afficher uniquement les données réelles ou un état vide/erreur honnête
  const [providers, setProviders] = useState<ExpertProfile[]>([]);
  const [materials, setMaterials] = useState<MaterialItem[]>([]);
  const [machineryFleet, setMachineryFleet] = useState<MachineryItem[]>([]);
  const [jobs, setJobs] = useState<JobOffer[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [espacePosts, setEspacePosts] = useState<EspacePost[]>([]);
  const [partners, setPartners] = useState<PartnerItem[]>([]);
  const [billboardAds, setBillboardAds] = useState<BillboardAd[]>([]);
  const [bootstrapLoadError, setBootstrapLoadError] = useState<string | null>(null);
  const [cvs, setCvs] = useState<CvItem[]>([]);
  const [adsLimit, setAdsLimit] = useState(20);
  const [expertsLimit, setExpertsLimit] = useState(20);
  const [productsLimit, setProductsLimit] = useState(20);
  const [cvsLimit, setCvsLimit] = useState(20);
  const [cmsPublicContents, setCmsPublicContents] = useState<CmsPublicContent[]>([]);
  const [adZonePricing, setAdZonePricing] = useState<BillboardZonePricing>(DEFAULT_PUB_ZONE_PRICING);
  const [ipGeoHint, setIpGeoHint] = useState<VisitorGeoZone | null>(null);
  const [cityManuallySelected, setCityManuallySelected] = useState(false);
  const [securityBlockedMsg, setSecurityBlockedMsg] = useState<string | null>(null);
  const [savedAdminSession, setSavedAdminSession] = useState<{ token: string; user: UserAccount } | null>(null);
  const [inAdminClientMode, setInAdminClientMode] = useState(false);
  const [adminEmbeddedPage, setAdminEmbeddedPage] = useState<AdminEmbeddedSitePage | null>(() =>
    getSavedAdminEmbeddedPage()
  );
  useEffect(() => {
    saveAdminEmbeddedPage(adminEmbeddedPage);
  }, [adminEmbeddedPage]);
  const [subscriptionConfig, setSubscriptionConfig] = useState<SubscriptionConfig>(INITIAL_SUBSCRIPTION_CONFIG);
  const [appSettingsState, setAppSettingsState] = useState<AppSettingsConfig | null>(null);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(INITIAL_SITE_SETTINGS);
  const [runtimeConfig, setRuntimeConfig] = useState<RuntimeVersionConfig>({
    id: 'config',
    version_site: APP_SITE_VERSION,
    temps_veille_secondes: DEFAULT_VEILLE_SECONDS,
  });
  const [globalMessage, setGlobalMessage] = useState<{ title: string; subtitle: string; enabled: boolean }>({
    title: "Période gratuite jusqu'en Janvier",
    subtitle: "Inscription gratuite - Abonnement payant à partir de Janvier",
    enabled: true,
  });
  const [r32Maintenance, setR32Maintenance] = useState<R32MaintenanceStandbyConfig | null>(null);
  const [r32PanneauEtat, setR32PanneauEtat] = useState<R32PanneauEtatConfig | null>(null);
  const [r32PartenairesConfig, setR32PartenairesConfig] = useState<R32PartenairesConfig | null>(null);
  const [r32InscriptionsConfig, setR32InscriptionsConfig] = useState<R32InscriptionsConfig | null>(null);
  const [r32AssistantConfig, setR32AssistantConfig] = useState<R32AssistantConfig | null>(null);
  const [r32BandeAnnonces, setR32BandeAnnonces] = useState<R32BandeAnnoncesConfig | null>(null);
  const [r32SloganText, setR32SloganText] = useState<string>('');
  const [showStandby, setShowStandby] = useState(false);
  const lastActivityAtRef = useRef<number>(Date.now());
  const [maxPriceFilter, setMaxPriceFilter] = useState<number>(DEFAULT_MAX_PRICE_FILTER);
  const hasAppSettingsRef = useRef(false);
  const [showIconSplash, setShowIconSplash] = useState<boolean>(() => !isHiddenAdminUrl());
  const [communauteThemeFilter, setCommunauteThemeFilter] = useState<string | null>(null);
  const [showSplash, setShowSplash] = useState<boolean>(() => !isHiddenAdminUrl());
  const handleIconSplashComplete = useCallback(() => {
    setShowIconSplash(false);
  }, []);
  const [prioritySplash, setPrioritySplash] = useState<{
    photoUrl?: string;
    title?: string;
    link?: string;
  }>(() => {
    try {
      const raw = typeof window !== 'undefined' ? window.localStorage.getItem('nayopro_priority_splash_v1') : null;
      if (raw) return JSON.parse(raw) as { photoUrl?: string; title?: string; link?: string };
    } catch {
      // ignore storage error
    }
    return {};
  });

  const applyPrioritySplashConfig = useCallback((cfg: AppSettingsConfig) => {
    const next = {
      photoUrl: cfg.priorityPhotoUrl,
      title: cfg.priorityTitle,
      link: cfg.priorityLink,
    };
    setPrioritySplash(next);
    try {
      if (typeof window !== 'undefined') {
        window.localStorage.setItem('nayopro_priority_splash_v1', JSON.stringify(next));
      }
    } catch {
      // ignore storage error
    }
  }, []);

  const syncAppSettingsLive = useCallback(
    (cfg: AppSettingsConfig) => {
      hasAppSettingsRef.current = true;
      setAppSettingsState(cfg);
      setMaxPriceFilter(cfg.maxPriceFilter);
      applyPrioritySplashConfig(cfg);
      syncAdminLanguageConfig(cfg.defaultLanguage, cfg.enabledLanguages);
      setSubscriptionConfig((prev) => resolveSubscriptionConfig(prev, cfg));
      onRatesUpdated({
        usdToCdf: cfg.tauxUSD,
        eurToCdf: cfg.tauxEUR,
        updatedAt: cfg.updatedAt,
      });
    },
    [applyPrioritySplashConfig, onRatesUpdated, syncAdminLanguageConfig]
  );

  useEffect(() => {
    if (!showSplash || showIconSplash) return;
    const timer = window.setTimeout(() => {
      setShowSplash(false);
    }, 4000);
    return () => window.clearTimeout(timer);
  }, [showSplash, showIconSplash]);

  useEffect(() => {
    return startAppAutoUpdateWatcher();
  }, []);

  const [currentUser, setCurrentUser] = useState<UserAccount | null>(() => {
    if (typeof window === 'undefined') return null;
    if (isHiddenAdminUrl(window.location.pathname)) {
      const restored = getSavedAdminSession();
      if (restored) {
        setAuthToken(restored.token);
        return restored.user;
      }
    }
    const savedUserRaw = localStorage.getItem('nayopro_current_user');
    const savedToken = localStorage.getItem('nayopro_auth_token');
    if (savedUserRaw) {
      if (!savedToken) {
        localStorage.removeItem('nayopro_current_user');
        return null;
      }
      try {
        const parsedUser = JSON.parse(savedUserRaw);
        if (parsedUser && parsedUser.id && parsedUser.role !== 'ADMIN') {
          return parsedUser;
        }
      } catch {}
      localStorage.removeItem('nayopro_current_user');
    }
    return null;
  });
  const [phoneFixModalDismissed, setPhoneFixModalDismissed] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (currentUser && currentUser.role !== 'ADMIN' && !isClientPreviewUser(currentUser)) {
      localStorage.setItem('nayopro_current_user', JSON.stringify(currentUser));
    } else if (!currentUser || currentUser.role === 'ADMIN') {
      localStorage.removeItem('nayopro_current_user');
    }
  }, [currentUser]);
  const [employeeSession, setEmployeeSession] = useState<EmployeeSessionProfile | null>(() => {
    if (typeof window === 'undefined') return null;
    if (isHiddenAdminUrl(window.location.pathname)) return null;
    const savedEmp = getSavedEmployeeSession();
    if (!savedEmp) return null;
    setEmployeeAuthToken(savedEmp.token);
    return savedEmp.profile;
  });
  const [currentProvider, setCurrentProvider] = useState<ExpertProfile | null>(null);
  const [authInitialMode, setAuthInitialMode] = useState<'client' | 'login' | 'devenir' | 'entreprise'>(() => {
    if (typeof window === 'undefined' || isHiddenAdminUrl(window.location.pathname)) {
      return 'client';
    }
    return isClientLoginPathname(window.location.pathname) ? 'login' : 'client';
  });
  const [authDrawerOpen, setAuthDrawerOpen] = useState(false);
  const [authDrawerMode, setAuthDrawerMode] = useState<'client' | 'login'>('client');
  const keepCielOuvertOnAuthRef = useRef(false);
  const [cielOuvertActive, setCielOuvertActive] = useState(false);
  const [detectedCityLabel, setDetectedCityLabel] = useState('Kinshasa - RDC');
  const [upgradeMode, setUpgradeMode] = useState<UpgradeMode>(null);
  const [standbySubTier, setStandbySubTier] = useState<'A' | 'B' | 'C' | undefined>(undefined);
  const [selectedSubPlanId, setSelectedSubPlanId] = useState<'1J' | '4J' | '1S' | '1M' | undefined>(undefined);
  const [dismissedInactivityBanner, setDismissedInactivityBanner] = useState(false);
  const [navAuthNotice, setNavAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    const onGotoRegister = () => {
      setNavAuthNotice(
        "Inscris-toi d'abord en tant que client, puis choisis Abonnement, Achat ou Vendre."
      );
      setAuthDrawerMode('client');
      setAuthDrawerOpen(true);
    };
    window.addEventListener('nayopro_goto_register', onGotoRegister);
    return () => window.removeEventListener('nayopro_goto_register', onGotoRegister);
  }, []);

  useEffect(() => {
    let active = true;
    const unsubRealtime = subscribeCielOuvertOnline(({ schedule, marketWindow }) => {
      if (!active) return;
      setCielOuvertActive(isCielOuvertClientOpen(schedule, marketWindow));
    });
    api
      .getCielOuvertState()
      .then((res) => {
        if (active && res?.schedule) {
          setCielOuvertActive(
            !res.closed && isCielOuvertClientOpen(res.schedule, res.marketWindow)
          );
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubRealtime();
    };
  }, []);

  const [marketQuery, setMarketQuery] = useState('');
  const [marketInitialTab, setMarketInitialTab] = useState<'Tout' | 'Matériaux' | 'Location Grue' | 'Boutique'>('Tout');
  const [pendingReserveItem, setPendingReserveItem] = useState<MaterialItem | null>(null);
  const [deptsBrowserModeLabel, setDeptsBrowserModeLabel] = useState<string | undefined>(undefined);
  const [expertQuery, setExpertQuery] = useState('');
  const [expertDeptId, setExpertDeptId] = useState('all');
  const [searchProvince, setSearchProvince] = useState('Kinshasa');
  const [searchCommune, setSearchCommune] = useState('');
  const [selectedExpert, setSelectedExpert] = useState<ExpertProfile | null>(null);
  const [selectedJob, setSelectedJob] = useState<JobOffer | null>(null);

  const [showConversations, setShowConversations] = useState(false);
  const [activeConversation, setActiveConversation] = useState<ConversationThread | null>(null);
  const [quoteFlowProvider, setQuoteFlowProvider] = useState<ExpertProfile | null>(null);
  const [sosContext, setSosContext] = useState<SosContext | null>(null);
  const [showProblemModal, setShowProblemModal] = useState(false);
  const [expertProducts, setExpertProducts] = useState<ExpertMarketProduct[]>([]);

  const [userGps, setUserGps] = useState<GeoPoint | null>(null);
  const [referenceProvince, setReferenceProvince] = useState('Kinshasa');
  const [referenceCommune, setReferenceCommune] = useState('Gombe');
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [mapFocusExpertId, setMapFocusExpertId] = useState<string | null>(null);
  const [mapRouteExpertId, setMapRouteExpertId] = useState<string | null>(null);
  const [mapActionNonce, setMapActionNonce] = useState(0);

  const requestUserGps = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('error');
      return;
    }
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserGps({
          lat: Number(pos.coords.latitude.toFixed(5)),
          lng: Number(pos.coords.longitude.toFixed(5)),
        });
        setGpsStatus('ok');
      },
      () => {
        setGpsStatus('error');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }, []);

  useEffect(() => {
    if ('permissions' in navigator && 'geolocation' in navigator) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((perm) => {
          if (perm.state === 'granted') {
            requestUserGps();
          }
        })
        .catch(() => {});
    }
  }, [requestUserGps]);

  useEffect(() => {
    if (userGps && currentUser && currentUser.role !== 'ADMIN' && !inAdminClientMode && !isClientPreviewUser(currentUser)) {
      api
        .locationPing({
          currentProvince: referenceProvince,
          currentCommune: referenceCommune,
          gpsLat: userGps.lat,
          gpsLng: userGps.lng,
        })
        .then((res) => {
          setCurrentUser(res.user);
          if (res.provider) setCurrentProvider(res.provider);
        })
        .catch(() => {});
    }
  }, [userGps, currentUser?.id, inAdminClientMode]);

  useEffect(() => {
    const handleGlobalClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement)?.closest('a[href*="/api/contact/go/"]');
      if (target && target instanceof HTMLAnchorElement) {
        const href = target.getAttribute('href');
        if (href) {
          const match = href.match(/\/api\/contact\/go\/([^/]+)\/([^/?]+)/);
          if (match) {
            const [, kind, id] = match;
            try {
              const urlObj = new URL(href, window.location.origin);
              const channel = urlObj.searchParams.get('channel') || 'whatsapp';
              const sourceBlock = urlObj.searchParams.get('sourceBlock') || kind;
              api.trackContactIntent(kind, id, channel, sourceBlock).catch(() => {});
            } catch {
              api.trackContactIntent(kind, id, 'whatsapp', kind).catch(() => {});
            }
          }
        }
      }
    };
    document.addEventListener('click', handleGlobalClick, { capture: true });
    return () => document.removeEventListener('click', handleGlobalClick, { capture: true });
  }, []);

  const fetchBootstrap = useCallback(async () => {
    try {
      const canUseFirestore = await testConnection();
      const isFirebaseSignedIn = canUseFirestore && Boolean(firebaseAuth.currentUser);
      if (!visitRecordedRef.current) {
        visitRecordedRef.current = true;
        if (canUseFirestore) {
          recordVisitorVisit().catch(() => {});
        }
        api.recordPublicVisit().catch(() => {});
      }
      const [
        serverRes,
        onlineRes,
        onlineEntRes,
        onlineAppSettingsRes,
        onlineRatesRes,
        onlineSettingsRes,
        onlineDeptsRes,
        onlinePricingRatesRes,
        onlinePaymentNumbersRes,
        onlineRuntimeConfigRes,
        onlinePubZonePricingRes,
        onlineGlobalMsgRes,
        onlineEspaceRes,
      ] = await Promise.allSettled([
        api.getBootstrap(),
        canUseFirestore ? fetchOnlinePublicCatalogFromServer() : Promise.resolve(null),
        canUseFirestore ? fetchOnlineEntreprises(false) : Promise.resolve([]),
        isFirebaseSignedIn ? fetchAppSettingsDocOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchExchangeRatesOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchSiteSettingsOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchDepartmentsOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchPricingRatesOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchPaymentNumbersOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchRuntimeConfigOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchPubZonePricingOnline() : Promise.resolve(null),
        isFirebaseSignedIn ? fetchGlobalMessageOnline() : Promise.resolve(null),
        canUseFirestore ? fetchEspacePostsFromFirestore(60) : Promise.resolve({ items: [], ok: false }),
      ]);

      const data = serverRes.status === 'fulfilled' ? serverRes.value : null;
      const online = onlineRes.status === 'fulfilled' ? onlineRes.value : null;
      const onlineEspace =
        onlineEspaceRes.status === 'fulfilled' && onlineEspaceRes.value?.ok
          ? onlineEspaceRes.value.items
          : [];
      const onlineAppSettings = onlineAppSettingsRes.status === 'fulfilled' ? onlineAppSettingsRes.value : null;
      const onlineRates = onlineRatesRes.status === 'fulfilled' ? onlineRatesRes.value : null;
      const onlineSettings = onlineSettingsRes.status === 'fulfilled' ? onlineSettingsRes.value : null;
      const onlineDepts = onlineDeptsRes.status === 'fulfilled' ? onlineDeptsRes.value : null;
      const onlinePricingRates = onlinePricingRatesRes.status === 'fulfilled' ? onlinePricingRatesRes.value : null;
      const onlinePaymentNumbers = onlinePaymentNumbersRes.status === 'fulfilled' ? onlinePaymentNumbersRes.value : null;
      const onlineRuntimeConfig = onlineRuntimeConfigRes.status === 'fulfilled' ? onlineRuntimeConfigRes.value : null;
      const onlinePubZonePricing = onlinePubZonePricingRes.status === 'fulfilled' ? onlinePubZonePricingRes.value : null;
      const onlineGlobalMsg = onlineGlobalMsgRes.status === 'fulfilled' ? onlineGlobalMsgRes.value : null;
      if (onlineRuntimeConfig) {
        setRuntimeConfig(onlineRuntimeConfig);
      }
      if (onlineGlobalMsg) {
        setGlobalMessage(onlineGlobalMsg);
      }
      if (onlinePubZonePricing) {
        setAdZonePricing(onlinePubZonePricing);
      } else if (data?.adZonePricing) {
        setAdZonePricing(data.adZonePricing);
      }

      if (online) {
        onlineFlagsRef.current = online.meta;
      }

      if (onlineAppSettings) {
        syncAppSettingsLive(onlineAppSettings);
      }

      const mergedAppSettings: AppSettingsConfig | null = onlineAppSettings || onlinePricingRates || onlinePaymentNumbers
        ? {
            maxPriceFilter: onlineAppSettings?.maxPriceFilter ?? DEFAULT_MAX_PRICE_FILTER,
            tauxUSD: onlinePricingRates?.usdToCdf ?? onlineAppSettings?.tauxUSD ?? DEFAULT_EXCHANGE_RATES.usdToCdf,
            tauxEUR: onlinePricingRates?.eurToCdf ?? onlineAppSettings?.tauxEUR ?? DEFAULT_EXCHANGE_RATES.eurToCdf,
            ...(onlineAppSettings || {}),
            ...(onlinePricingRates
              ? {
                  categoryPricing: onlinePricingRates.categoryPricing,
                  priceExpertCdf: onlinePricingRates.categoryPricing.EXPERT.C,
                  priceVendeurCdf: onlinePricingRates.categoryPricing.VENDEUR.C,
                  priceFournisseurCdf: onlinePricingRates.categoryPricing.FOURNISSEUR.C,
                  priceEntrepriseCdf: onlinePricingRates.categoryPricing.ENTREPRISE.C,
                  freeUntilJanuary: onlinePricingRates.freeUntilJanuary,
                  tauxUSD: onlinePricingRates.usdToCdf,
                  tauxEUR: onlinePricingRates.eurToCdf,
                }
              : {}),
            ...(onlinePaymentNumbers && onlinePaymentNumbers.length > 0
              ? { paymentNumbers: onlinePaymentNumbers }
              : {}),
          }
        : null;

      if (mergedAppSettings) {
        setAppSettingsState(mergedAppSettings);
      }
      if (onlinePricingRates?.usdToCdf && onlinePricingRates?.eurToCdf) {
        onRatesUpdated({
          usdToCdf: onlinePricingRates.usdToCdf,
          eurToCdf: onlinePricingRates.eurToCdf,
          updatedAt: onlinePricingRates.updatedAt,
        });
      }

      if (!data && !online) {
        let restoredAny = false;
        const cachedAds = loadLastKnownRealPublications<BillboardAd>('billboardAds');
        const cachedProvs = loadLastKnownRealPublications<ExpertProfile>('providers');
        const cachedMats = loadLastKnownRealPublications<MaterialItem>('materials');
        const cachedParts = loadLastKnownRealPublications<PartnerItem>('partners');
        const cachedPosts = loadLastKnownRealPublications<EspacePost>('espacePosts');
        if (cachedAds.items.length > 0) {
          restoredAny = true;
          setBillboardAds((prev) => (prev.length > 0 ? prev : cachedAds.items));
        }
        if (cachedProvs.items.length > 0) {
          restoredAny = true;
          setProviders((prev) => (prev.length > 0 ? prev : cachedProvs.items));
        }
        if (cachedMats.items.length > 0) {
          restoredAny = true;
          setMaterials((prev) => (prev.length > 0 ? prev : cachedMats.items));
        }
        if (cachedParts.items.length > 0) {
          restoredAny = true;
          setPartners((prev) => (prev.length > 0 ? prev : cachedParts.items));
        }
        if (cachedPosts.items.length > 0) {
          restoredAny = true;
          setEspacePosts((prev) => (prev.length > 0 ? prev : cachedPosts.items));
        }
        setBootstrapLoadError(
          restoredAny
            ? "Connexion à la base instable : affichage des dernières publications réelles connues (aucune donnée d'exemple). Reconnexion en cours..."
            : "Impossible de contacter la base de données pour le moment. Aucune donnée d'exemple n'a été affichée."
        );
      } else {
        setBootstrapLoadError(null);
      }

      if (data) {
        setDepartments(
          Array.isArray(onlineDepts) && onlineDepts.length > 0
            ? onlineDepts
            : Array.isArray(data.departments)
              ? data.departments
              : INITIAL_DEPARTMENTS
        );
        setMachineryFleet(Array.isArray(data.machineryFleet) ? data.machineryFleet : []);
        setJobs(Array.isArray(data.jobs) ? data.jobs : []);
        setReviews(Array.isArray(data.reviews) ? data.reviews : []);
        const srvPosts: EspacePost[] = filterRealPublicItems(
          Array.isArray(data.espacePosts) ? data.espacePosts : []
        );
        const combinedInitialPosts: EspacePost[] = [...srvPosts];
        const seenInitialPostIds = new Set(combinedInitialPosts.map((p) => p.id));
        for (const fp of filterRealPublicItems(onlineEspace)) {
          if (!seenInitialPostIds.has(fp.id)) {
            seenInitialPostIds.add(fp.id);
            combinedInitialPosts.push(fp);
          }
        }
        combinedInitialPosts.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
        setEspacePosts((prev) =>
          mergePreserveRealOnEmptyOrError(prev, combinedInitialPosts, {
            allowIntentionalEmpty: false,
            cacheKey: 'espacePosts',
          }).items
        );
        void fetchPublicationsCommunaute(50)
          .then((fsPubs) => {
            const extraPosts: EspacePost[] = filterRealPublicItems(fsPubs)
              .filter(isCommunautePublicationPubliclyVisible)
              .map((p) => ({
                id: p.id,
                type: 'TRAVAIL' as const,
                authorUserId: p.userId || '',
                title: p.auteurNom ? `Publication de ${p.auteurNom}` : 'Publication Communauté',
                description: p.texte,
                authorName: p.auteurNom || 'Membre NAYOpro',
                authorMatricule: 'NAYO-MB',
                authorRole: 'CLIENT',
                authorPhone: '',
                province: 'Kinshasa',
                commune: 'Gombe',
                hidden: false,
                status: 'approuvee',
                isPublished: true,
                likes: [],
                comments: [],
                createdAt: p.date ? p.date.toISOString() : new Date().toISOString(),
              }));
            const seenIds = new Set(combinedInitialPosts.map((sp) => sp.id));
            const merged = [...combinedInitialPosts];
            for (const ep of extraPosts) {
              if (!seenIds.has(ep.id)) {
                seenIds.add(ep.id);
                merged.unshift(ep);
              }
            }
            if (merged.length > 0) {
              saveLastKnownRealPublications('espacePosts', merged);
              setEspacePosts(merged);
            }
          })
          .catch(() => {});
        setSubscriptionConfig(resolveSubscriptionConfig(data.subscriptionConfig, mergedAppSettings));
        if (data.siteSettings || onlineSettings) {
          setSiteSettings((prev) => {
            const next = {
              ...prev,
              ...(data.siteSettings || {}),
              ...(onlineSettings || {}),
            };
            if (typeof document !== 'undefined' && next.siteName) {
              document.title = `${next.siteName} — ${next.heroTitle}`;
            }
            return next;
          });
        }
        if (!onlineAppSettings && !onlinePricingRates) {
          if (onlineRates) {
            onRatesUpdated(onlineRates);
          } else if (data.exchangeRates) {
            onRatesUpdated(data.exchangeRates);
          }
        }
      } else {
        setSubscriptionConfig((prev) => resolveSubscriptionConfig(prev, mergedAppSettings));
        if (Array.isArray(onlineDepts) && onlineDepts.length > 0) setDepartments(onlineDepts);
        if (onlineSettings) {
          setSiteSettings((prev) => ({ ...prev, ...onlineSettings }));
        }
        if (!onlineAppSettings && !onlinePricingRates && onlineRates) onRatesUpdated(onlineRates);
      }

      if (!data && onlineEspace.length > 0) {
        const cleanOnlinePosts = filterRealPublicItems(onlineEspace);
        saveLastKnownRealPublications('espacePosts', cleanOnlinePosts);
        setEspacePosts((prev) =>
          mergePreserveRealOnEmptyOrError(prev, cleanOnlinePosts, {
            allowIntentionalEmpty: false,
            cacheKey: 'espacePosts',
          }).items
        );
      }

      if (Array.isArray(data?.deletedBillboardAdIds)) {
        syncServerDeletedAdIds(data.deletedBillboardAdIds);
      }
      const deletedAdSet = getLocallyDeletedAdIds();
      if (online && Array.isArray(online.billboardAds) && online.billboardAds.length > 0) {
        firestoreAdsLiveRef.current = true;
        const sortedAds = filterRealPublicItems(online.billboardAds)
          .filter((a) => a && a.id && !deletedAdSet.has(a.id))
          .sort((a, b) => {
            const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
            const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
            return bTime - aTime;
          });
        setBillboardAds((prev) => {
          const allPrevDeleted = prev.length > 0 && prev.every((item) => deletedAdSet.has(item.id));
          return mergePreserveRealOnEmptyOrError(prev, sortedAds, {
            allowIntentionalEmpty: allPrevDeleted || Boolean(online?.meta?.adsSynced),
            cacheKey: 'billboardAds',
          }).items;
        });
      } else if (Array.isArray(data?.billboardAds)) {
        const sortedAds = filterRealPublicItems(data.billboardAds)
          .filter((a) => a && a.id && !deletedAdSet.has(a.id))
          .sort((a, b) => {
            const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
            const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
            return bTime - aTime;
          });
        setBillboardAds((prev) => {
          const allPrevDeleted = prev.length > 0 && prev.every((item) => deletedAdSet.has(item.id));
          return mergePreserveRealOnEmptyOrError(prev, sortedAds, {
            allowIntentionalEmpty: allPrevDeleted || firestoreAdsLiveRef.current,
            cacheKey: 'billboardAds',
          }).items;
        });
      }

      if (online && (online.meta.partnersSynced || online.partners.length > 0)) {
        const nextPartners = filterRealPublicItems(Array.isArray(online.partners) ? online.partners : []);
        setPartners((prev) =>
          mergePreserveRealOnEmptyOrError(prev, nextPartners, {
            allowIntentionalEmpty: Boolean(online.meta.partnersSynced),
            cacheKey: 'partners',
          }).items
        );
      } else if (Array.isArray(data?.partners)) {
        const nextPartners = filterRealPublicItems(data.partners);
        setPartners((prev) =>
          mergePreserveRealOnEmptyOrError(prev, nextPartners, {
            allowIntentionalEmpty: Boolean(onlineFlagsRef.current.partnersSynced),
            cacheKey: 'partners',
          }).items
        );
      }

      const baseProviders =
        online && (online.meta.providersSynced || online.providers.length > 0)
          ? Array.isArray(online.providers)
            ? online.providers
            : []
          : Array.isArray(data?.providers)
            ? data.providers
            : [];
      const onlineEnts = onlineEntRes.status === 'fulfilled' && Array.isArray(onlineEntRes.value) ? onlineEntRes.value : [];
      const nextProviders = filterRealPublicItems(
        onlineEnts.length > 0
          ? (() => {
              const seen = new Set(baseProviders.map((p) => p?.id).filter(Boolean));
              return [...baseProviders.filter(Boolean), ...onlineEnts.filter((ent) => ent && !seen.has(ent.id))];
            })()
          : baseProviders.filter(Boolean)
      );
      if (nextProviders.length > 0 || (online && online.meta.providersSynced)) {
        setProviders((prev) =>
          mergePreserveRealOnEmptyOrError(prev, nextProviders, {
            allowIntentionalEmpty: false,
            cacheKey: 'providers',
          }).items
        );
      }

      if (online && (online.meta.materialsSynced || online.materials.length > 0)) {
        const nextMaterials = filterRealPublicItems(Array.isArray(online.materials) ? online.materials : []);
        setMaterials((prev) =>
          mergePreserveRealOnEmptyOrError(prev, nextMaterials, {
            allowIntentionalEmpty: false,
            cacheKey: 'materials',
          }).items
        );
      } else if (Array.isArray(data?.materials)) {
        const nextMaterials = filterRealPublicItems(data.materials);
        setMaterials((prev) =>
          mergePreserveRealOnEmptyOrError(prev, nextMaterials, {
            allowIntentionalEmpty: false,
            cacheKey: 'materials',
          }).items
        );
      }
    } catch (err) {
      console.error('Erreur chargement NAYOPRO:', err);
      const cachedAds = loadLastKnownRealPublications<BillboardAd>('billboardAds');
      const cachedProvs = loadLastKnownRealPublications<ExpertProfile>('providers');
      const cachedMats = loadLastKnownRealPublications<MaterialItem>('materials');
      const cachedPosts = loadLastKnownRealPublications<EspacePost>('espacePosts');
      let restoredAny = false;
      if (cachedAds.items.length > 0) {
        restoredAny = true;
        setBillboardAds((prev) => (prev.length > 0 ? prev : cachedAds.items));
      }
      if (cachedProvs.items.length > 0) {
        restoredAny = true;
        setProviders((prev) => (prev.length > 0 ? prev : cachedProvs.items));
      }
      if (cachedMats.items.length > 0) {
        restoredAny = true;
        setMaterials((prev) => (prev.length > 0 ? prev : cachedMats.items));
      }
      if (cachedPosts.items.length > 0) {
        restoredAny = true;
        setEspacePosts((prev) => (prev.length > 0 ? prev : cachedPosts.items));
      }
      setBootstrapLoadError(
        restoredAny
          ? "Erreur temporaire de lecture en ligne : affichage des dernières publications réelles connues (aucune donnée fictive)."
          : "Erreur de lecture des données en ligne. Aucune donnée fictive n'a été affichée — vérifiez votre connexion et réessayez."
      );
    }
  }, [onRatesUpdated]);

  useEffect(() => {
    let active = true;
    void testConnection().then((ok) => {
      if (active) setFirestoreReachable(ok);
    });
    const handleOnline = () => {
      void testConnection({ forceRefresh: true }).then((ok) => {
        if (active) setFirestoreReachable(ok);
      });
    };
    const handleOffline = () => {
      if (active) setFirestoreReachable(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    const unsubscribeAuth = onAuthStateChanged(firebaseAuth, (user) => {
      setFirebaseAuthReady(Boolean(user));
      if (user) {
        void testConnection({ forceRefresh: true }).then((ok) => {
          if (active) setFirestoreReachable(ok);
        });
      }
    });
    return () => {
      active = false;
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribeAuth();
    };
  }, []);

  // Écouteurs temps réel paginés (20 éléments par défaut + chargement incrémental +20)
  // Source de vérité unique Firestore : toute publication, modification, blocage ou suppression
  // se répercute immédiatement sur Accueil + TV + Admin + téléphone/ordinateur sans actualiser.
  useEffect(() => {
    if (!firestoreReachable) return;
    const unsubscribeAds = subscribeOnlineBillboardAds(
      (ads) => {
        firestoreAdsLiveRef.current = true;
        onlineFlagsRef.current.adsSynced = true;
        const deletedAdSet = getLocallyDeletedAdIds();
        const nextAds = filterRealPublicItems(Array.isArray(ads) ? ads : [])
          .filter((a) => a && a.id && !deletedAdSet.has(a.id))
          .sort((a, b) => {
            const pinDiff = Number(Boolean(b.pinnedTop)) - Number(Boolean(a.pinnedTop));
            if (pinDiff !== 0) return pinDiff;
            const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
            const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
            return bTime - aTime;
          });
        setBillboardAds((prev) => {
          const allPrevDeleted = prev.length > 0 && prev.every((item) => deletedAdSet.has(item.id));
          return mergePreserveRealOnEmptyOrError(prev, nextAds, {
            allowIntentionalEmpty: allPrevDeleted || firestoreAdsLiveRef.current,
            cacheKey: 'billboardAds',
          }).items;
        });
      },
      (err) => {
        console.warn('Firestore publicites listener notice (publications réelles conservées):', err?.message || err);
      },
      Math.max(50, adsLimit),
      false
    );
    return () => unsubscribeAds();
  }, [adsLimit, firestoreReachable]);

  useEffect(() => {
    if (!firestoreReachable) return;
    const unsubscribeExperts = subscribeExpertsPaginated(
      expertsLimit,
      (provs) => {
        const safeProvs = filterRealPublicItems(Array.isArray(provs) ? provs.filter(Boolean) : []);
        if (onlineFlagsRef.current.providersSynced || safeProvs.length > 0) {
          onlineFlagsRef.current.providersSynced = true;
          setProviders((prev) =>
            mergePreserveRealOnEmptyOrError(prev, safeProvs, {
              allowIntentionalEmpty: false,
              cacheKey: 'providers',
            }).items
          );
        }
      },
      (err) => {
        console.warn('Firestore experts listener notice (profils réels conservés):', err?.message || err);
      }
    );
    return () => unsubscribeExperts();
  }, [expertsLimit, firestoreReachable]);

  useEffect(() => {
    if (!firestoreReachable) return;
    const unsubscribeProducts = subscribeProduitsMarchePaginated(
      productsLimit,
      (mats) => {
        const safeMats = filterRealPublicItems(Array.isArray(mats) ? mats.filter(Boolean) : []);
        if (onlineFlagsRef.current.materialsSynced || safeMats.length > 0) {
          onlineFlagsRef.current.materialsSynced = true;
          setMaterials((prev) =>
            mergePreserveRealOnEmptyOrError(prev, safeMats, {
              allowIntentionalEmpty: false,
              cacheKey: 'materials',
            }).items
          );
        }
      },
      (err) => {
        console.warn('Firestore produits_marche listener notice (produits réels conservés):', err?.message || err);
      }
    );
    return () => unsubscribeProducts();
  }, [productsLimit, firestoreReachable]);

  useEffect(() => {
    if (!firestoreReachable) return;
    const unsubscribeCvs = subscribeCvsPaginated(cvsLimit, (nextCvs) => {
      const safeCvs = filterRealPublicItems(Array.isArray(nextCvs) ? nextCvs.filter(Boolean) : []);
      if (safeCvs.length > 0) {
        setCvs(safeCvs);
      }
    });
    return () => unsubscribeCvs();
  }, [cvsLimit, firestoreReachable]);

  useEffect(() => {
    void fetchBootstrap();
    api
      .getPublicGeo()
      .then((geo) => {
        if (geo && (geo.province || geo.pays || geo.ville)) {
          setIpGeoHint(geo);
        }
      })
      .catch(() => {});

    const onSecurityBlocked = (ev: Event) => {
      const detail = (ev as CustomEvent<string>).detail;
      setSecurityBlockedMsg(detail || 'Accès refusé. Compte bloqué.');
    };
    window.addEventListener('nayopro-security-blocked', onSecurityBlocked);

    if (!firestoreReachable) {
      return () => {
        window.removeEventListener('nayopro-security-blocked', onSecurityBlocked);
      };
    }

    const unsubscribePartners = subscribePartnersCollectionOnline((pts) => {
      const safePts = Array.isArray(pts) ? pts.filter(Boolean) : [];
      if (onlineFlagsRef.current.partnersSynced || safePts.length > 0) {
        onlineFlagsRef.current.partnersSynced = true;
        setPartners(safePts);
      }
    });
    const unsubscribeAppSettings = subscribeAppSettingsDocOnline((cfg: AppSettingsConfig) => {
      syncAppSettingsLive(cfg);
    });
    const unsubscribeRates = subscribeExchangeRatesOnline((rates) => {
      if (!hasAppSettingsRef.current) {
        onRatesUpdated(rates);
      }
    });
    const unsubscribeSettings = subscribeSiteSettingsOnline((patch) => {
      setSiteSettings((prev) => ({ ...prev, ...patch }));
    });
    const unsubscribeDepts = subscribeDepartmentsOnline((depts) => {
      if (Array.isArray(depts) && depts.length > 0) {
        setDepartments(depts);
      }
    });
    const unsubscribePricingRates = subscribePricingRatesOnline((data) => {
      setSubscriptionConfig((prev) => ({
        ...prev,
        categoryPricing: data.categoryPricing || prev.categoryPricing,
        priceExpertCdf: data.categoryPricing?.EXPERT?.C ?? prev.priceExpertCdf,
        priceVendeurCdf: data.categoryPricing?.VENDEUR?.C ?? prev.priceVendeurCdf,
        priceFournisseurCdf: data.categoryPricing?.FOURNISSEUR?.C ?? prev.priceFournisseurCdf,
        priceEntrepriseCdf: data.categoryPricing?.ENTREPRISE?.C ?? prev.priceEntrepriseCdf,
        freeUntilJanuary: typeof data.freeUntilJanuary === 'boolean' ? data.freeUntilJanuary : prev.freeUntilJanuary,
      }));
      if (data.usdToCdf && data.eurToCdf) {
        onRatesUpdated({
          usdToCdf: data.usdToCdf,
          eurToCdf: data.eurToCdf,
          updatedAt: data.updatedAt || new Date().toISOString(),
        });
      }
    });
    const unsubscribePaymentNumbers = subscribePaymentNumbersOnline((nums) => {
      setSubscriptionConfig((prev) => ({ ...prev, paymentNumbers: nums }));
      setAppSettingsState((prev) => (prev ? { ...prev, paymentNumbers: nums } : prev));
    });
    const unsubscribeRuntimeConfig = subscribeRuntimeConfigOnline((cfg) => {
      setRuntimeConfig(cfg);
    });
    const unsubscribePubZonePricing = subscribePubZonePricingOnline((pricing) => {
      setAdZonePricing(pricing);
    });
    const unsubscribeGlobalMsg = subscribeGlobalMessageOnline((msg) => {
      setGlobalMessage(msg);
    });
    const unsubscribeR32All = subscribeR32AllLiveOnline({
      onTaux: (cfg) => {
        if (!hasAppSettingsRef.current) {
          onRatesUpdated({
            usdToCdf: cfg.usdToCdf,
            eurToCdf: cfg.eurToCdf,
            updatedAt: cfg.updatedAt || new Date().toISOString(),
          });
        }
      },
      onPricingRates: (data) => {
        setSubscriptionConfig((prev) => ({
          ...prev,
          categoryPricing: (data.categoryPricing as SubscriptionConfig['categoryPricing']) || prev.categoryPricing,
          priceExpertCdf: data.categoryPricing?.EXPERT?.C ?? prev.priceExpertCdf,
          priceVendeurCdf: data.categoryPricing?.VENDEUR?.C ?? prev.priceVendeurCdf,
          priceFournisseurCdf: data.categoryPricing?.FOURNISSEUR?.C ?? prev.priceFournisseurCdf,
          priceEntrepriseCdf: data.categoryPricing?.ENTREPRISE?.C ?? prev.priceEntrepriseCdf,
          freeUntilJanuary: typeof data.freeUntilJanuary === 'boolean' ? data.freeUntilJanuary : prev.freeUntilJanuary,
        }));
      },
      onGlobalMessage: (msg) => {
        setGlobalMessage({ title: msg.title, subtitle: msg.subtitle, enabled: msg.enabled });
      },
      onBandeAnnonces: (cfg) => setR32BandeAnnonces(cfg),
      onMaintenanceStandby: (cfg) => {
        setR32Maintenance(cfg);
        setRuntimeConfig((prev) => ({
          ...prev,
          temps_veille_secondes: cfg.temps_veille_secondes,
        }));
      },
      onPanneauEtat: (cfg) => setR32PanneauEtat(cfg),
      onPartenairesConfig: (cfg) => setR32PartenairesConfig(cfg),
      onInscriptionsConfig: (cfg) => setR32InscriptionsConfig(cfg),
      onAssistantConfig: (cfg) => setR32AssistantConfig(cfg),
      onSlogan: (cfg) => setR32SloganText(cfg.slogan || ''),
    });
    const unsubscribeCmsPublic = subscribePublishedCmsContents(
      (items) => {
        setCmsPublicContents(items);
      },
      () => {
        // Tolérance silencieuse
      }
    );

    return () => {
      unsubscribePartners();
      unsubscribeAppSettings();
      unsubscribeRates();
      unsubscribeSettings();
      unsubscribeDepts();
      unsubscribePricingRates();
      unsubscribePaymentNumbers();
      unsubscribeRuntimeConfig();
      unsubscribePubZonePricing();
      unsubscribeGlobalMsg();
      unsubscribeR32All();
      unsubscribeCmsPublic();
      window.removeEventListener('nayopro-security-blocked', onSecurityBlocked);
    };
  }, [fetchBootstrap, firebaseAuthReady, firestoreReachable, onRatesUpdated, syncAppSettingsLive]);

  // Hydratation serveur publique des réglages Règle 32 (garantit la lecture même sans auth Firebase)
  useEffect(() => {
    let cancelled = false;
    api
      .getPublicR32Settings()
      .then((res) => {
        if (cancelled || !res?.bundle) return;
        const b = res.bundle;
        if (b.taux && !hasAppSettingsRef.current) {
          onRatesUpdated({
            usdToCdf: b.taux.usdToCdf,
            eurToCdf: b.taux.eurToCdf,
            updatedAt: b.taux.updatedAt || new Date().toISOString(),
          });
        }
        if (b.pricing_rates) {
          setSubscriptionConfig((prev) => ({
            ...prev,
            categoryPricing: (b.pricing_rates.categoryPricing as SubscriptionConfig['categoryPricing']) || prev.categoryPricing,
            priceExpertCdf: b.pricing_rates.categoryPricing?.EXPERT?.C ?? prev.priceExpertCdf,
            priceVendeurCdf: b.pricing_rates.categoryPricing?.VENDEUR?.C ?? prev.priceVendeurCdf,
            priceFournisseurCdf: b.pricing_rates.categoryPricing?.FOURNISSEUR?.C ?? prev.priceFournisseurCdf,
            priceEntrepriseCdf: b.pricing_rates.categoryPricing?.ENTREPRISE?.C ?? prev.priceEntrepriseCdf,
            freeUntilJanuary:
              typeof b.pricing_rates.freeUntilJanuary === 'boolean'
                ? b.pricing_rates.freeUntilJanuary
                : prev.freeUntilJanuary,
          }));
        }
        if (b.global_message) {
          setGlobalMessage({
            title: b.global_message.title,
            subtitle: b.global_message.subtitle,
            enabled: b.global_message.enabled,
          });
        }
        if (b.bande_annonces) setR32BandeAnnonces(b.bande_annonces);
        if (b.maintenance_standby) {
          setR32Maintenance(b.maintenance_standby);
          setRuntimeConfig((prev) => ({
            ...prev,
            temps_veille_secondes: b.maintenance_standby.temps_veille_secondes,
          }));
        }
        if (b.panneau_etat) setR32PanneauEtat(b.panneau_etat);
        if (b.partenaires_config) setR32PartenairesConfig(b.partenaires_config);
        if (b.inscriptions_config) setR32InscriptionsConfig(b.inscriptions_config);
        if (b.assistant_config) setR32AssistantConfig(b.assistant_config);
        if (b.fetes_annonces) {
          applyRemoteFestiveAnnouncementCache(b.fetes_annonces);
        }
        if (b.slogan_defilant?.slogan && typeof window !== 'undefined') {
          setR32SloganText(b.slogan_defilant.slogan);
          try {
            localStorage.setItem('nayopro_custom_slogan', b.slogan_defilant.slogan);
          } catch {
            // ignore
          }
          window.dispatchEvent(new CustomEvent('nayopro_slogan_updated', { detail: b.slogan_defilant.slogan }));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [onRatesUpdated]);

  // Signal sonore doux pour un Expert/Entreprise lorsqu'un nouveau devis ou demande urgente arrive
  const lastAlertCountsRef = useRef<{ quotes: number; urgent: number } | null>(null);
  useEffect(() => {
    if (!currentUser || (currentUser.role !== 'PRESTATAIRE' && currentUser.role !== 'ENTREPRISE')) {
      lastAlertCountsRef.current = null;
      return;
    }
    let cancelled = false;
    let lastCheckAt = 0;
    const checkIncoming = async () => {
      if (document.hidden) return;
      lastCheckAt = Date.now();
      try {
        const dash = await api.getProviderDashboard();
        if (cancelled) return;
        const qCount = dash.quotes.length;
        const uCount = (dash.urgentDemands || []).length;
        if (lastAlertCountsRef.current) {
          if (qCount > lastAlertCountsRef.current.quotes || uCount > lastAlertCountsRef.current.urgent) {
            playQuoteChime();
          }
        }
        lastAlertCountsRef.current = { quotes: qCount, urgent: uCount };
      } catch {
        // ignore polling error
      }
    };
    const onVisibility = () => {
      if (!document.hidden && Date.now() - lastCheckAt >= 60_000) {
        void checkIncoming();
      }
    };
    if (!document.hidden) {
      void checkIncoming();
    }
    document.addEventListener('visibilitychange', onVisibility);
    const timer = window.setInterval(() => {
      void checkIncoming();
    }, 60_000);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(timer);
    };
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    const syncRouteUrl = () => {
      const nextPath = window.location.pathname;
      const nextHash = (window.location.hash || '').toLowerCase();
      setCurrentPathname(nextPath);
      if (isHiddenAdminUrl(nextPath)) {
        setShowSplash(false);
        if (inAdminClientMode || isClientPreviewUser(currentUser)) {
          if (nextHash === '#experts') setActiveTab('experts');
          else if (nextHash === '#marche') setActiveTab('market');
          else if (nextHash === '#emploi') setActiveTab('jobs');
          else if (nextHash === '#entreprises') setActiveTab('companies');
          else if (nextHash === '#profil') setActiveTab('profile');
          else if (nextHash === '#ciel-ouvert') setActiveTab('ciel-ouvert');
          return;
        }
        if (nextHash === '#ciel-ouvert') {
          window.history.replaceState(null, '', nextPath);
        }
        const restored = getSavedAdminSession();
        if (restored) {
          setAuthToken(restored.token);
          setCurrentUser((prev) => (prev?.role === 'ADMIN' ? prev : restored.user));
        }
        return;
      }
      if (isConditionsUrl(nextPath)) {
        setActiveTab('conditions');
      } else if (isVerifyInvoiceUrl(nextPath)) {
        setActiveTab('verify-invoice');
      } else if (isStripeReturnUrl(nextPath, window.location.search)) {
        setActiveTab('stripe-return');
      } else if (isClientLoginPathname(nextPath)) {
        setAuthInitialMode('login');
        setActiveTab('profile');
      } else if (isClientSignupPathname(nextPath)) {
        setAuthInitialMode('client');
        setActiveTab('profile');
      } else if (nextHash === '#experts') {
        setActiveTab('experts');
      } else if (nextHash === '#marche') {
        setActiveTab('market');
      } else if (nextHash === '#emploi') {
        setActiveTab('jobs');
      } else if (nextHash === '#entreprises') {
        setActiveTab('companies');
      } else if (nextHash === '#profil') {
        setActiveTab('profile');
      } else if (nextHash === '#abonnement' || nextHash === '#paiement') {
        if (!currentUser) {
          setNavAuthNotice("Tu n'es pas encore inscrit. Inscris-toi d'abord en tant que client, puis choisis Abonnement / Paiement.");
          setAuthDrawerMode('client');
          setAuthDrawerOpen(true);
        } else {
          setActiveTab('subscription');
        }
      } else if (nextHash === '#ciel-ouvert') {
        setActiveTab('ciel-ouvert');
      } else if (
        activeTab === 'conditions' ||
        activeTab === 'verify-invoice' ||
        activeTab === 'stripe-return'
      ) {
        setActiveTab('home');
      }
    };
    window.addEventListener('hashchange', syncRouteUrl);
    window.addEventListener('popstate', syncRouteUrl);
    return () => {
      window.removeEventListener('hashchange', syncRouteUrl);
      window.removeEventListener('popstate', syncRouteUrl);
    };
  }, [activeTab, currentUser, inAdminClientMode]);

  // Inject/remove <meta name="robots" content="noindex, nofollow"> sur la porte secrète Admin
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const isAdminSurface =
      isHiddenAdminUrl(currentPathname) || currentUser?.role === 'ADMIN';
    const existing = document.querySelector('meta[name="robots"][data-nayopro-admin="1"]');
    if (isAdminSurface && !existing) {
      const m = document.createElement('meta');
      m.name = 'robots';
      m.content = 'noindex, nofollow, noarchive';
      m.setAttribute('data-nayopro-admin', '1');
      document.head.appendChild(m);
    } else if (!isAdminSurface && existing) {
      existing.remove();
    }
  }, [currentPathname, currentUser?.role]);

  // Synchronise la langue explicitement choisie avec le compte connecté (sans jamais écraser un choix local explicite)
  useEffect(() => {
    if (!currentUser || isClientPreviewUser(currentUser)) return;
    const onUserLangChanged = (ev: Event) => {
      const nextLang = (ev as CustomEvent<string>).detail;
      if (!nextLang || !['fr', 'en', 'ln', 'sw', 'pt', 'es'].includes(nextLang)) return;
      if (currentUser.preferredLanguage === nextLang) return;
      void api.updatePreferredLanguage(nextLang as AppLanguage).catch(() => {});
    };
    window.addEventListener('nayopro_user_lang_changed', onUserLangChanged);
    return () => window.removeEventListener('nayopro_user_lang_changed', onUserLangChanged);
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser?.preferredLanguage) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage?.getItem('nayopro_user_lang_choice')) {
        return; // Ne jamais écraser un choix explicite local
      }
    } catch {
      // ignore storage restrictions
    }
    if (currentUser.preferredLanguage !== lang) {
      setLang(currentUser.preferredLanguage);
    }
  }, [currentUser?.id, currentUser?.preferredLanguage, lang, setLang]);

  const DEFAULT_TAB_ANCHOR: Partial<Record<MainTab, string>> = {
    home: 'accueil',
    experts: 'experts',
    'depts-services': 'depts',
    market: 'marche',
    jobs: 'emploi',
    companies: 'entreprises',
    profile: 'profil',
  };

  const navigateTo = useCallback((tab: MainTab, focusId?: string) => {
    if (isHiddenAdminUrl() && !inAdminClientMode) {
      return;
    }
    if ((tab === 'subscription' || tab === 'orders') && !currentUser) {
      setNavAuthNotice(
        "Tu n'es pas encore inscrit. Inscris-toi d'abord en tant que client, après tu pourras choisir Abonnement / Achat / Vendre."
      );
      setAuthDrawerMode('client');
      setAuthDrawerOpen(true);
      setActiveTab('profile');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    keepCielOuvertOnAuthRef.current = false;
    setNavAuthNotice(null);
    setActiveTab(tab);
    if (
      typeof window !== 'undefined' &&
      currentUser?.role !== 'ADMIN' &&
      !inAdminClientMode &&
      !isClientPreviewUser(currentUser)
    ) {
      if (tab === 'conditions' && !window.location.pathname.endsWith('/conditions-nayopro')) {
        window.history.pushState(null, '', '/conditions-nayopro');
        setCurrentPathname('/conditions-nayopro');
      } else if (tab === 'verify-invoice' && !window.location.pathname.endsWith('/verifier-facture')) {
        window.history.pushState(null, '', '/verifier-facture');
        setCurrentPathname('/verifier-facture');
      } else if (
        tab !== 'conditions' &&
        tab !== 'verify-invoice' &&
        tab !== 'stripe-return' &&
        (window.location.pathname.endsWith('/conditions-nayopro') ||
          window.location.pathname.endsWith('/verifier-facture') ||
          window.location.pathname.endsWith('/paiement-stripe'))
      ) {
        window.history.pushState(null, '', '/');
        setCurrentPathname('/');
      }
    }
    const resolvedId = focusId || DEFAULT_TAB_ANCHOR[tab];
    if (resolvedId) {
      scrollToTargetId(resolvedId);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [currentUser, inAdminClientMode]);

  const handleScrollHomeSection = (sectionId: string) => {
    if (activeTab !== 'home') {
      setActiveTab('home');
    }
    scrollToTargetId(sectionId);
  };

  const handleOpenUpgrade = (mode: 'expert' | 'seller' | 'company', focusId?: string) => {
    if (isViewOnlyRef.current) {
      setViewOnlyBlockedOpen(true);
      return;
    }
    if (!currentUser) {
      setAuthDrawerMode('client');
      setAuthDrawerOpen(true);
      return;
    }
    setUpgradeMode(mode);
    const defaultFocus =
      mode === 'seller' ? 'vendeur' : mode === 'company' ? 'entreprise-form' : 'profil';
    navigateTo('profile', focusId || defaultFocus);
  };

  const handleSelectExpert = (expert: ExpertProfile) => {
    setSelectedExpert(expert);
    api
      .trackProviderView(expert.id)
      .then((res) => {
        setProviders((prev) => prev.map((p) => (p.id === expert.id ? { ...p, viewsCount: res.viewsCount } : p)));
      })
      .catch(() => {});
  };

  const handleModalViewOnMap = (expert: ExpertProfile) => {
    setSelectedExpert(null);
    setMapFocusExpertId(expert.id);
    setMapRouteExpertId(null);
    setMapActionNonce((n) => n + 1);
    if (activeTab !== 'home' && activeTab !== 'experts') {
      setActiveTab('experts');
    }
  };

  const handleModalShowRoute = (expert: ExpertProfile) => {
    setSelectedExpert(null);
    setMapFocusExpertId(expert.id);
    setMapRouteExpertId(expert.id);
    setMapActionNonce((n) => n + 1);
    if (activeTab !== 'home' && activeTab !== 'experts') {
      setActiveTab('experts');
    }
  };

  const handleOrderMaterial = (material: MaterialItem) => {
    if (isViewOnlyRef.current) {
      setViewOnlyBlockedOpen(true);
      return;
    }
    api
      .createMaterialOrder({
        materialId: material.id,
        quantity: 1,
        province: currentUser?.province || material.province || 'Kinshasa',
        commune: currentUser?.commune || material.commune,
        clientName: currentUser?.name || undefined,
        clientPhone: currentUser?.phone || undefined,
      })
      .then((res) => {
        if (firebaseAuth.currentUser && !inAdminClientMode && currentUser?.id !== 'usr-client-preview-admin') {
          void saveDemandeOnline({
            id: res.order.id,
            requestType: 'MATERIAUX',
            clientName: res.order.clientName || currentUser?.name || 'Client NAYOPRO',
            clientPhone: currentUser?.phone || undefined,
            providerName: material.supplier,
            serviceLabel: `${material.name} (x1)`,
            commune: currentUser?.commune || material.commune,
            estimatedPriceCdf: material.priceCdf,
            details: `Commande ${res.order.orderNumber} · 1 × ${material.name}`,
          }).catch(() => {});
        }
      })
      .catch(() => {});
  };

  const handleStartConversation = async (params: {
    partnerProviderId?: string;
    partnerUserId?: string;
    subject: string;
    contextType: 'EXPERT' | 'VENDEUR' | 'ENTREPRISE' | 'MARCHE' | 'EMPLOI';
    initialMessage?: string;
  }) => {
    if (isViewOnlyRef.current) {
      setViewOnlyBlockedOpen(true);
      return;
    }
    if (!currentUser) {
      setAuthDrawerMode('client');
      setAuthDrawerOpen(true);
      return;
    }
    try {
      const res = await api.startConversation(params);
      setSelectedExpert(null);
      setActiveConversation(res.conversation);
      setShowConversations(true);
    } catch {
      setSelectedExpert(null);
      setActiveConversation(null);
      setShowConversations(true);
    }
  };

  const handleOpenSos = (ctx: SosContext = {}) => {
    if (!siteSettings.sosEnabled) return;
    setSelectedExpert(null);
    setSosContext(ctx);
  };

  const handleAdminAuthenticated = useCallback((token: string, user: UserAccount) => {
    if (user.role !== 'ADMIN' || !token) {
      return;
    }
    setClientPreviewToken(null);
    saveAdminSession(token, user);
    setCurrentUser(user);
    setCurrentProvider(null);
    setUpgradeMode(null);
    setInAdminClientMode(false);
    setShowSplash(false);
    setShowStandby(false);
    void fetchBootstrap();
  }, [fetchBootstrap]);

  const handleAuthenticated = (
    token: string,
    user: UserAccount,
    provider: ExpertProfile | null,
    goSubscription = false
  ) => {
    if (user.role === 'ADMIN') {
      handleAdminAuthenticated(token, user);
      return;
    }
    setClientPreviewToken(null);
    setAuthToken(token);
    setCurrentUser(user);
    setCurrentProvider(provider);
    setPhoneFixModalDismissed(false);
    setUpgradeMode(null);
    if (user.province) {
      setReferenceProvince(user.province);
      setSearchProvince(user.province);
    }
    if (user.commune) {
      setReferenceCommune(user.commune);
    }
    const stayOnCielOuvert = keepCielOuvertOnAuthRef.current;
    keepCielOuvertOnAuthRef.current = false;
    if (!stayOnCielOuvert) {
      if (goSubscription && (user.role === 'PRESTATAIRE' || user.role === 'ENTREPRISE')) {
        navigateTo('subscription');
      } else if (user.role === 'CLIENT') {
        navigateTo('home');
      } else {
        navigateTo('profile');
      }
    }
    void fetchBootstrap();
  };

  const handleLogout = useCallback(() => {
    const previewToken = getClientPreviewToken();
    if (previewToken) {
      api.adminExitClientMode(previewToken).catch(() => {});
      setClientPreviewToken(null);
    }
    const activeToken = getAuthToken();
    if (activeToken) {
      api.logout(activeToken).catch(() => {});
    }
    if (savedAdminSession?.token && savedAdminSession.token !== activeToken) {
      api.logout(savedAdminSession.token).catch(() => {});
    }
    signOutFirebaseAdmin().catch(() => {});
    clearSavedAdminSession();
    setAuthToken(null);
    setCurrentUser(null);
    setCurrentProvider(null);
    setPhoneFixModalDismissed(false);
    setSavedAdminSession(null);
    setInAdminClientMode(false);
    saveAdminEmbeddedPage(null);
    setAdminEmbeddedPage(null);
    setSelectedExpert(null);
    setShowConversations(false);
    setActiveConversation(null);
    setQuoteFlowProvider(null);
    setSosContext(null);
    setUpgradeMode(null);
    setAuthInitialMode('client');
    if (typeof window !== 'undefined' && isHiddenAdminUrl(window.location.pathname)) {
      // Sur l'adresse secrète Admin, on reste strictement sur la page Connexion Admin (jamais de redirection vers /login ou clients)
      setShowSplash(false);
      setShowStandby(false);
      return;
    }
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', '/');
      setCurrentPathname('/');
    }
    setActiveTab('home');
  }, [savedAdminSession]);

  const handleEnterAdminClientMode = useCallback(async (options?: { tab?: MainTab; openStandby?: boolean }) => {
    if (!currentUser || currentUser.role !== 'ADMIN') return;
    setClientPreviewToken(null);
    const currentAdminToken = getSavedAdminSession()?.token || getAuthToken();
    if (!currentAdminToken) {
      throw new Error('Session Boss Admin introuvable. Rechargez le Bureau Admin.');
    }
    const res = await api.adminEnterClientMode();
    if (!res?.ok || !res.clientToken || res.clientUser?.role !== 'CLIENT' || res.clientToken === currentAdminToken) {
      throw new Error('Le serveur n’a pas pu initialiser le bac à sable Mode Client.');
    }
    // Conserve intacte la session Boss dans localStorage + mémoire : le jeton d’aperçu reste isolé
    saveAdminSession(currentAdminToken, currentUser);
    setSavedAdminSession({ token: currentAdminToken, user: currentUser });
    setClientPreviewToken(res.clientToken);
    setCurrentUser(res.clientUser);
    setCurrentProvider(null);
    setAdminEmbeddedPage(null);
    setShowIconSplash(false);
    setShowSplash(false);
    setShowStandby(Boolean(options?.openStandby));
    setInAdminClientMode(true);
    setActiveTab(options?.tab || 'home');
  }, [currentUser]);

  const handleReturnToAdminMode = useCallback(() => {
    const adminBackup = savedAdminSession || getSavedAdminSession();
    const previewToken = getClientPreviewToken();
    setClientPreviewToken(null);
    if (previewToken) {
      api.adminExitClientMode(previewToken).catch(() => {});
    } else if (adminBackup?.token) {
      api.adminExitClientMode(adminBackup.token).catch(() => {});
    }
    if (!adminBackup) return;
    saveAdminSession(adminBackup.token, adminBackup.user);
    setAuthToken(adminBackup.token);
    setCurrentUser(adminBackup.user);
    setCurrentProvider(null);
    setSavedAdminSession(null);
    setAdminEmbeddedPage(null);
    setShowStandby(false);
    setInAdminClientMode(false);
  }, [savedAdminSession]);

  const handleExitStandby = useCallback(() => {
    lastActivityAtRef.current = Date.now();
    setShowStandby(false);
  }, []);

  const handleAdViewedCountUpdated = useCallback((adId: string, vuesTotales: number) => {
    setBillboardAds((prev) =>
      prev.map((a) =>
        a.id === adId
          ? {
              ...a,
              vues: Math.max(Number(a.vues || 0), Number(a.vues_totales || 0), vuesTotales),
              vues_totales: Math.max(Number(a.vues || 0), Number(a.vues_totales || 0), vuesTotales),
            }
          : a
      )
    );
  }, []);

  const visitorZone: VisitorGeoZone = detectVisitorZoneSilent({
    currentUser: currentUser && currentUser.role !== 'ADMIN' ? currentUser : null,
    gpsCoords: userGps,
    ipGeo: ipGeoHint,
    referenceProvince: cityManuallySelected ? referenceProvince : undefined,
    referenceCommune: cityManuallySelected ? referenceCommune : undefined,
  });

  // Vérification douce de la session persistée au montage / rechargement (Admin et Membre)
  useEffect(() => {
    if (!currentUser || inAdminClientMode) return;
    const token = getAuthToken();
    if (!token) {
      if (currentUser.role !== 'ADMIN') {
        handleLogout();
      }
      return;
    }
    let cancelled = false;
    api
      .getMe()
      .then((res) => {
        if (cancelled) return;
        if (currentUser.role === 'ADMIN') {
          if (res?.user?.role === 'ADMIN') {
            setCurrentUser(res.user);
            refreshSavedAdminSessionToken(undefined, res.user);
          }
        } else if (res?.user && res.user.role !== 'ADMIN') {
          setCurrentUser(res.user);
          if (res.provider !== undefined) {
            setCurrentProvider(res.provider);
          }
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) {
          handleLogout();
        }
      });
    return () => {
      cancelled = true;
    };
  }, [currentUser?.id, currentUser?.role, inAdminClientMode, handleLogout]);

  // Déconnexion automatique après 24 heures d'inactivité dans le Bureau Admin
  useEffect(() => {
    if (currentUser?.role !== 'ADMIN') return;
    let idleTimer: number | null = null;
    const resetIdle = () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        handleLogout();
      }, ADMIN_SESSION_TTL_MS);
    };
    resetIdle();
    const events: Array<keyof WindowEventMap> = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, resetIdle, { passive: true }));
    return () => {
      if (idleTimer) window.clearTimeout(idleTimer);
      events.forEach((ev) => window.removeEventListener(ev, resetIdle));
    };
  }, [currentUser?.role, handleLogout]);

  // RÈGLE VERROUILLÉE : Un profil Expert / Vendeur / Fournisseur / Entreprise reste CACHÉ tant qu'il n'est pas ACTIF
  const safeProviders = Array.isArray(providers) ? providers.filter(Boolean) : [];
  const activeExperts = safeProviders.filter((p) => p.accountCategory === 'EXPERT' && p.subscriptionStatus === 'ACTIF');
  const activeCompanies = safeProviders.filter((p) => p.accountCategory === 'ENTREPRISE' && p.subscriptionStatus === 'ACTIF');
  const isSecretAdminRoute = isHiddenAdminUrl(currentPathname);
  const isAuthenticatedAdmin = currentUser?.role === 'ADMIN' && Boolean(getAuthToken());
  const isAdminInClientPreview =
    (inAdminClientMode || isClientPreviewUser(currentUser)) &&
    Boolean(savedAdminSession || getSavedAdminSession());
  const isLocked = isSecretAdminRoute && !isAuthenticatedAdmin && !isAdminInClientPreview;

  // Veille Automatique Règle 32 : respecte exactement la durée choisie par le Boss (y compris 60s / 90s)
  const rawVeilleSec =
    r32Maintenance?.temps_veille_secondes ?? runtimeConfig.temps_veille_secondes ?? DEFAULT_VEILLE_SECONDS;
  const configuredVeilleSec = Math.min(3600, Math.max(10, Math.round(Number(rawVeilleSec) || DEFAULT_VEILLE_SECONDS)));
  const veilleDurationMs = configuredVeilleSec * 1000;
  const isStandbyEnabled = r32Maintenance?.standbyEnabled !== false;
  useEffect(() => {
    if (!isStandbyEnabled || isLocked || (isAuthenticatedAdmin && !inAdminClientMode)) return;

    const recordActivity = () => {
      lastActivityAtRef.current = Date.now();
    };
    const onMouseMove = (e: MouseEvent) => {
      if (Math.abs(e.movementX) > 0 || Math.abs(e.movementY) > 0) {
        recordActivity();
      }
    };

    const passiveEvents: Array<keyof WindowEventMap> = [
      'pointerdown',
      'mousedown',
      'touchstart',
      'touchmove',
      'keydown',
      'wheel',
      'scroll',
    ];
    passiveEvents.forEach((ev) => window.addEventListener(ev, recordActivity, { passive: true }));
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('scroll', recordActivity, { passive: true, capture: true });

    const interval = window.setInterval(() => {
      if (showStandby) return;
      const activeEl = document.activeElement as HTMLElement | null;
      const activeTag = activeEl?.tagName;
      const isEditingInput =
        activeTag === 'INPUT' ||
        activeTag === 'TEXTAREA' ||
        activeTag === 'SELECT' ||
        activeEl?.isContentEditable === true;
      const isBusyDom = Boolean(document.querySelector('[data-nayopro-busy="true"]'));
      const isBusyModal = Boolean(quoteFlowProvider || showProblemModal || showConversations || sosContext);
      if (isEditingInput || isBusyDom || isBusyModal) {
        lastActivityAtRef.current = Date.now();
        return;
      }

      if (Date.now() - lastActivityAtRef.current >= veilleDurationMs) {
        setShowSplash(false);
        setShowStandby(true);
      }
    }, 500);

    return () => {
      window.clearInterval(interval);
      passiveEvents.forEach((ev) => window.removeEventListener(ev, recordActivity));
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('scroll', recordActivity, { capture: true });
    };
  }, [isStandbyEnabled, isLocked, quoteFlowProvider, showConversations, showProblemModal, showStandby, sosContext, veilleDurationMs]);

  const splashPhotoSrc =
    prioritySplash.photoUrl ||
    'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=1400&q=85';
  const splashSafeLink =
    prioritySplash.link && /^(https?:\/\/|tel:|mailto:)/i.test(prioritySplash.link.trim())
      ? prioritySplash.link.trim()
      : undefined;

  const effectiveCountryCode = (
    serverDetectedCountryCode ||
    detectedCountryCode ||
    country.code ||
    'CD'
  ).toUpperCase();
  const effectiveCountryInfo =
    WORLD_COUNTRIES.find((c) => c.code.toUpperCase() === effectiveCountryCode) || {
      code: effectiveCountryCode,
      name: country.name,
      flag: country.flag,
      dialCode: country.dialCode,
    };
  const isBossOrAdminRoute =
    isSecretAdminRoute || isAuthenticatedAdmin || isAdminInClientPreview || isFounderAdminEmail(currentUser?.email);
  const currentCountryStatus: CountryRestrictionStatus =
    countryStatuses[effectiveCountryCode] || 'AUTHORIZED';
  const isBlockedTotal = currentCountryStatus === 'BLOCKED_TOTAL' && !isBossOrAdminRoute;
  const isViewOnly = currentCountryStatus === 'VIEW_ONLY' && !isBossOrAdminRoute;
  isViewOnlyRef.current = isViewOnly;

  const blockCopy = COUNTRY_BLOCK_MESSAGES[lang] || COUNTRY_BLOCK_MESSAGES.fr;

  useEffect(() => {
    if (!isViewOnly) return;
    const RESTRICTED_ACTION_RE =
      /s['’]?inscrire|inscription|se connecter|connexion|sign\s*up|register|log\s*in|sign\s*in|commander|order|acheter|buy|devenir\s+(vendeur|expert|entreprise|membre)|become\s+(a\s+)?(seller|expert|company)|r[eé]server(\s+une\s+table)?|reserve|envoyer|send|contacter|contact|message|discuter|chat|publier|publish|postuler|apply|payer|pay|souscrire|subscribe|demander\s+un\s+devis|request\s+quote|ajouter\s+au\s+panier|add\s+to\s+cart|cr[eé]er\s+un\s+compte|create\s+account|komikomisa|kosomba|tinda\s+message|usajili|nunua|agiza/i;

    const handleClickCapture = (ev: MouseEvent) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-allow-view-only="true"]')) return;
      const control = target.closest('button, a, [role="button"]') as HTMLElement | null;
      if (!control) return;
      if (control.getAttribute('data-allow-view-only') === 'true') return;
      const label = `${control.textContent || ''} ${control.getAttribute('aria-label') || ''} ${control.getAttribute('title') || ''}`
        .replace(/\s+/g, ' ')
        .trim();
      if (!label) return;
      if (RESTRICTED_ACTION_RE.test(label)) {
        ev.preventDefault();
        ev.stopPropagation();
        setViewOnlyBlockedOpen(true);
      }
    };

    const handleSubmitCapture = (ev: SubmitEvent) => {
      const form = ev.target as HTMLFormElement | null;
      if (!form) return;
      if (form.getAttribute('role') === 'search') return;
      if (form.closest('[data-allow-view-only="true"]')) return;
      ev.preventDefault();
      ev.stopPropagation();
      setViewOnlyBlockedOpen(true);
    };

    document.addEventListener('click', handleClickCapture, true);
    document.addEventListener('submit', handleSubmitCapture, true);
    return () => {
      document.removeEventListener('click', handleClickCapture, true);
      document.removeEventListener('submit', handleSubmitCapture, true);
    };
  }, [isViewOnly]);

  // ROUTE ADMIN SECRÈTE : si non connecté en Admin, afficher DIRECTEMENT la page Connexion Admin (aucune redirection /login ou clients)
  if (isLocked) {
    return <AdminLoginPage onAuthenticated={handleAdminAuthenticated} />;
  }

  // BLOCAGE TOTAL PAR PAYS (IP / connexion détectée avant choix manuel)
  if (isBlockedTotal) {
    return (
      <div
        className="fixed inset-0 z-[200] bg-[#071A3E] flex items-start sm:items-center justify-center p-6 pt-safe pb-safe overflow-y-auto overscroll-contain text-white text-center"
        dir={String(lang) === 'ar' ? 'rtl' : 'ltr'}
      >
        <div className="max-w-md w-full bg-slate-900 border-2 border-red-500 rounded-3xl p-8 space-y-6 shadow-2xl my-auto">
          <div className="w-16 h-16 rounded-full bg-red-500/20 text-red-400 flex items-center justify-center mx-auto text-3xl font-black">
            🚫
          </div>
          <div className="space-y-2.5">
            <h1 className="font-display font-black text-2xl text-red-400">
              {blockCopy.totalTitle}
            </h1>
            <p className="text-base font-bold text-white leading-relaxed">
              {blockCopy.totalBody}
            </p>
            <p className="text-xs font-semibold text-slate-300">
              {effectiveCountryInfo.flag} {effectiveCountryInfo.name} ({effectiveCountryInfo.code})
            </p>
          </div>
          <div className="pt-4 border-t border-slate-800 text-[11px] text-slate-400 font-mono">
            NAYOPRO · {effectiveCountryInfo.code} · {effectiveCountryInfo.dialCode}
          </div>
        </div>
      </div>
    );
  }

  // Règle 32 : Mode maintenance public (jamais bloquant pour la route secrète Admin ni pour le Boss connecté)
  if (
    r32Maintenance?.maintenanceEnabled &&
    !isSecretAdminRoute &&
    !isAuthenticatedAdmin &&
    !isAdminInClientPreview
  ) {
    return (
      <div className="min-h-screen bg-[#071A3E] text-white flex items-center justify-center p-6 text-center">
        <div className="max-w-lg w-full bg-slate-900/90 border-2 border-[#FFC107] rounded-3xl p-8 space-y-5 shadow-2xl">
          <div className="flex justify-center mx-auto py-1">
            <NayoLivingLogo size="lg-icon" showText={false} />
          </div>
          <div className="space-y-2">
            <h1 className="font-display font-black text-2xl text-[#FFC107]">
              NAYOPRO en maintenance
            </h1>
            <p className="text-sm sm:text-base font-semibold text-slate-100 leading-relaxed">
              {r32Maintenance.maintenanceMessage ||
                'La plateforme NAYOPRO est momentanément en maintenance. Merci de revenir dans quelques instants.'}
            </p>
          </div>
          <p className="text-xs text-slate-400">
            Pour toute urgence : {siteSettings.supportWhatsapp || '+243 841 150 076'}
          </p>
        </div>
      </div>
    );
  }

  const sharedModals = (
    <>
      {selectedExpert && !isLocked && (
        <ExpertDetailModal
          expert={selectedExpert}
          reviews={reviews}
          currentUser={currentUser}
          userGps={userGps}
          referenceCommune={referenceCommune}
          onClose={() => setSelectedExpert(null)}
          onRequireAuth={() => {
            if (isViewOnlyRef.current) {
              setSelectedExpert(null);
              setViewOnlyBlockedOpen(true);
              return;
            }
            setSelectedExpert(null);
            setAuthDrawerMode('client');
            setAuthDrawerOpen(true);
          }}
          onViewOnMap={(exp) => {
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              setSelectedExpert(null);
              setMapFocusExpertId(exp.id);
              setMapRouteExpertId(null);
              setMapActionNonce((n) => n + 1);
              setAdminEmbeddedPage('experts');
              return;
            }
            handleModalViewOnMap(exp);
          }}
          onShowRoute={(exp) => {
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              setSelectedExpert(null);
              setMapFocusExpertId(exp.id);
              setMapRouteExpertId(exp.id);
              setMapActionNonce((n) => n + 1);
              setAdminEmbeddedPage('experts');
              return;
            }
            handleModalShowRoute(exp);
          }}
          onStartConversation={(exp) =>
            void handleStartConversation({
              partnerProviderId: exp.id,
              subject: `${exp.profession} — ${exp.name}`,
              contextType: exp.accountCategory === 'ENTREPRISE' ? 'ENTREPRISE' : 'EXPERT',
            })
          }
          onOpenQuoteFlow={(exp) => {
            if (isViewOnlyRef.current) {
              setSelectedExpert(null);
              setViewOnlyBlockedOpen(true);
              return;
            }
            setSelectedExpert(null);
            setQuoteFlowProvider(exp);
          }}
          onOpenSos={(exp) =>
            handleOpenSos({
              counterpartName: exp.name,
              counterpartMatricule: exp.matricule,
              counterpartPhone: exp.phone,
              service: exp.profession,
            })
          }
          onQuoteCreated={() => void fetchBootstrap()}
          onReviewCreated={(newReview, updatedProvider) => {
            setReviews((prev) => [newReview, ...prev]);
            setProviders((prev) => prev.map((p) => (p.id === updatedProvider.id ? updatedProvider : p)));
            setSelectedExpert(updatedProvider);
          }}
        />
      )}

      {quoteFlowProvider && !isLocked && (
        <QuoteFlowModal
          provider={quoteFlowProvider}
          currentUser={currentUser}
          onClose={() => setQuoteFlowProvider(null)}
          onRequireAuth={() => {
            setQuoteFlowProvider(null);
            setAuthDrawerMode('client');
            setAuthDrawerOpen(true);
          }}
          onSubmitted={() => {
            setQuoteFlowProvider(null);
            void fetchBootstrap();
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              setAdminEmbeddedPage(null);
            } else {
              navigateTo('orders');
            }
          }}
        />
      )}

      {!isLocked && (
        <AuthBottomDrawer
          isOpen={authDrawerOpen}
          initialMode={authDrawerMode}
          onClose={() => setAuthDrawerOpen(false)}
          onAuthenticated={handleAuthenticated}
          onOpenConditions={() => {
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              void handleEnterAdminClientMode({ tab: 'conditions' });
            } else {
              navigateTo('conditions');
            }
          }}
          inscriptionsConfig={r32InscriptionsConfig}
        />
      )}

      {showConversations && currentUser && !isLocked && (
        <ConversationModal
          currentUser={currentUser}
          initialConversation={activeConversation}
          onOpenSos={(ctx) => {
            setShowConversations(false);
            handleOpenSos(ctx);
          }}
          onClose={() => {
            setShowConversations(false);
            setActiveConversation(null);
          }}
        />
      )}

      {sosContext && !isLocked && (
        <SosModal
          currentUser={currentUser}
          counterpartName={sosContext.counterpartName}
          counterpartMatricule={sosContext.counterpartMatricule}
          counterpartPhone={sosContext.counterpartPhone}
          service={sosContext.service}
          quoteOrInvoiceRef={sosContext.quoteOrInvoiceRef}
          conversationId={sosContext.conversationId}
          autoSendOnOpen
          onClose={() => setSosContext(null)}
        />
      )}

      {showProblemModal && !isLocked && (
        <ProblemPhotoModal
          currentUser={currentUser}
          defaultProvince={referenceProvince}
          defaultCommune={referenceCommune}
          onClose={() => setShowProblemModal(false)}
          onOpenConditions={() => {
            setShowProblemModal(false);
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              void handleEnterAdminClientMode({ tab: 'conditions' });
            } else {
              navigateTo('conditions');
            }
          }}
        />
      )}

      {!isLocked && (
        <StandbyScreensaver
          isOpen={showStandby}
          onExit={handleExitStandby}
          onSelectExpert={(exp) => {
            lastActivityAtRef.current = Date.now();
            setShowStandby(false);
            handleSelectExpert(exp);
          }}
          experts={activeExperts}
          billboardAds={billboardAds}
          partners={partners}
          subscriptionConfig={subscriptionConfig}
          appSettings={appSettingsState}
          adZonePricing={adZonePricing}
          paymentNumbers={subscriptionConfig.paymentNumbers || appSettingsState?.paymentNumbers}
          visitorZone={visitorZone}
          onAdViewed={handleAdViewedCountUpdated}
          onOpenSubscription={(opts) => {
            lastActivityAtRef.current = Date.now();
            setShowStandby(false);
            setStandbySubTier(opts?.tier);
            if (opts?.planId) setSelectedSubPlanId(opts.planId);
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              void handleEnterAdminClientMode({ tab: 'subscription' });
            } else {
              navigateTo('subscription');
            }
          }}
          onOpenPubs={() => {
            lastActivityAtRef.current = Date.now();
            setShowStandby(false);
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              void handleEnterAdminClientMode({ tab: 'espace-pro' });
            } else {
              navigateTo('espace-pro');
            }
          }}
          onOpenBibliotheque={() => {
            lastActivityAtRef.current = Date.now();
            setShowStandby(false);
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              void handleEnterAdminClientMode({ tab: 'bibliotheque' });
            } else {
              navigateTo('bibliotheque');
            }
          }}
          onOpenMarket={() => {
            lastActivityAtRef.current = Date.now();
            setShowStandby(false);
            if (isAuthenticatedAdmin && !inAdminClientMode) {
              void handleEnterAdminClientMode({ tab: 'market' });
            } else {
              navigateTo('market');
            }
          }}
          globalMessage={globalMessage}
          panneauEnabled={r32PanneauEtat?.enabled !== false}
          partenairesBannerEnabled={r32PartenairesConfig?.bannerEnabled !== false}
          tvHeadline={r32Maintenance?.tvConfig?.headline}
          tvTickerText={r32Maintenance?.tvConfig?.tickerText}
          showSubscriptionsBar={r32Maintenance?.tvConfig?.showSubscriptionsBar !== false}
          latestBroadcast={r32BandeAnnonces?.latestMessage || undefined}
          officialSlogan={r32SloganText || undefined}
        />
      )}
    </>
  );

  const navigateInsideAdminOrClient = (block: MainTab) => {
    if (
      block === 'home' ||
      block === 'experts' ||
      block === 'market' ||
      block === 'ciel-ouvert' ||
      block === 'profile'
    ) {
      setAdminEmbeddedPage(block);
      return;
    }
    void handleEnterAdminClientMode({ tab: block });
  };

  // BUREAU ADMIN AUTHENTIFIÉ : bureau + toutes les pages du site accessibles directement + barre fixe en bas
  if (isAuthenticatedAdmin && !inAdminClientMode) {
    const adminPageTitles: Record<AdminEmbeddedSitePage, string> = {
      home: "Page d'Accueil",
      experts: 'Page Expert',
      market: 'Page Marché',
      'ciel-ouvert': 'Marché Ciel Ouvert',
      profile: 'Page Profil / Client',
      wallet: 'Wallet & Dettes 20%',
    };

    return (
      <div className="min-h-screen flex flex-col bg-[#F5F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 pb-20">
        {adminEmbeddedPage === null ? (
          <AdminDashboard
            onDataChanged={() => void fetchBootstrap()}
            onLogout={handleLogout}
            onAppSettingsUpdated={syncAppSettingsLive}
            onEnterClientMode={handleEnterAdminClientMode}
            onOpenSitePage={(page) => setAdminEmbeddedPage(page)}
            onOpenStandbyTv={() => {
              setShowSplash(false);
              setShowStandby(true);
            }}
          />
        ) : (
          <div className="flex-1 flex flex-col">
            <div className="sticky top-0 z-40 bg-[#071A3E] text-white border-b-2 border-[#FFC107] px-4 py-2.5 shadow-lg">
              <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-[#FFC107] text-[#071A3E] text-[10px] font-black uppercase">
                    ADMIN PLEIN POUVOIR
                  </span>
                  <span className="text-xs sm:text-sm font-extrabold text-white">
                    {adminPageTitles[adminEmbeddedPage]}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-black">
                  <button
                    type="button"
                    onClick={() => setAdminEmbeddedPage(null)}
                    className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] hover:opacity-90"
                  >
                    ← Bureau Admin
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSplash(false);
                      setShowStandby(true);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-purple-600 text-white hover:bg-purple-700"
                  >
                    NAYO PRO TV
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleEnterAdminClientMode({
                        tab:
                          adminEmbeddedPage === 'wallet'
                            ? 'profile'
                            : adminEmbeddedPage,
                      })
                    }
                    className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white"
                  >
                    Mode Client Réel
                  </button>
                  <button
                    id="btn-deconnexion"
                    type="button"
                    onClick={handleLogout}
                    className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white"
                  >
                    Déconnexion
                  </button>
                </div>
              </div>
            </div>

            <main className="flex-1 pb-8">
              {adminEmbeddedPage === 'home' && (
                <HomeView
                  currentUser={currentUser}
                  departments={departments}
                  experts={activeExperts}
                  materials={materials}
                  partners={partners}
                  billboardAds={billboardAds}
                  hasMoreAds={billboardAds.length >= adsLimit}
                  onLoadMoreAds={() => setAdsLimit((n) => n + 20)}
                  cmsPublicContents={cmsPublicContents}
                  visitorZone={visitorZone}
                  onAdViewed={handleAdViewedCountUpdated}
                  isAdmin
                  onDeleteAd={async (ad) => {
                    await api.adminDeleteAd(ad.id).catch(() => null);
                    markAdIdLocallyDeleted(ad.id);
                    await deleteBillboardAdOnline(ad.id).catch(() => null);
                    setBillboardAds((prev) => prev.filter((item) => item.id !== ad.id));
                  }}
                  siteSettings={siteSettings}
                  panneauEtat={r32PanneauEtat}
                  partenairesConfig={r32PartenairesConfig}
                  maxPriceFilter={maxPriceFilter}
                  referenceProvince={referenceProvince}
                  referenceCommune={referenceCommune}
                  onSearchSubmit={(q, target, deptId, prov, comm) => {
                    if (prov) {
                      setSearchProvince(prov);
                      setReferenceProvince(prov);
                    }
                    if (comm) {
                      setSearchCommune(comm);
                      setReferenceCommune(comm);
                    }
                    if (target === 'market') {
                      setMarketInitialTab('Tout');
                      setMarketQuery(q);
                      setAdminEmbeddedPage('market');
                    } else if (target === 'jobs') {
                      setSelectedJob(null);
                      void handleEnterAdminClientMode({ tab: 'jobs' });
                    } else {
                      setExpertQuery(q);
                      setExpertDeptId(deptId || 'all');
                      setAdminEmbeddedPage('experts');
                    }
                  }}
                  onNavigateBlock={(block, focusId) => {
                    if (block === 'market') {
                      setMarketQuery('');
                      setMarketInitialTab(focusId === 'louer' ? 'Location Grue' : 'Tout');
                    }
                    if (block === 'experts') {
                      setExpertQuery('');
                      setExpertDeptId('all');
                    }
                    if (block === 'jobs') setSelectedJob(null);
                    if (block === 'depts-services') setDeptsBrowserModeLabel(undefined);
                    navigateInsideAdminOrClient(block);
                  }}
                  onOpenDeptsServices={(label) => {
                    setDeptsBrowserModeLabel(label);
                    void handleEnterAdminClientMode({ tab: 'depts-services' });
                  }}
                  onOpenProblemPhoto={() => setShowProblemModal(true)}
                  onSelectExpert={handleSelectExpert}
                  onReserveMarketItem={(mat) => {
                    setPendingReserveItem(mat);
                    setMarketInitialTab('Tout');
                    setAdminEmbeddedPage('market');
                  }}
                  onOpenAuthMode={(mode) => {
                    setAuthInitialMode(mode);
                    setUpgradeMode(null);
                    setAdminEmbeddedPage('profile');
                  }}
                  onOpenSubscription={(planId) => {
                    if (planId) setSelectedSubPlanId(planId);
                    void handleEnterAdminClientMode({ tab: 'subscription' });
                  }}
                />
              )}

              {adminEmbeddedPage === 'experts' && (
                <ExpertsView
                  departments={departments}
                  experts={activeExperts}
                  currentUser={currentUser}
                  initialQuery={expertQuery}
                  initialDepartmentId={expertDeptId}
                  initialProvince={searchProvince}
                  initialCommune={searchCommune}
                  userGps={userGps}
                  referenceProvince={referenceProvince}
                  referenceCommune={referenceCommune}
                  gpsStatus={gpsStatus}
                  onRequestGps={requestUserGps}
                  onChangeReferenceProvince={setReferenceProvince}
                  onChangeReferenceCommune={setReferenceCommune}
                  externalFocusExpertId={mapFocusExpertId}
                  externalRouteExpertId={mapRouteExpertId}
                  externalActionNonce={mapActionNonce}
                  onSelectExpert={handleSelectExpert}
                  onBecomeExpert={() => setAdminEmbeddedPage('profile')}
                  hasMoreExperts={activeExperts.length >= expertsLimit}
                  onLoadMoreExperts={() => setExpertsLimit((n) => n + 20)}
                  expertProducts={expertProducts}
                  onAddExpertProduct={(product) => setExpertProducts((prev) => [product, ...prev])}
                  materials={materials}
                  partners={partners}
                  onOpenSubscription={(planId) => {
                    if (planId) setSelectedSubPlanId(planId);
                    void handleEnterAdminClientMode({ tab: 'subscription' });
                  }}
                />
              )}

              {adminEmbeddedPage === 'market' && (
                <MarketView
                  materials={materials}
                  machineryFleet={machineryFleet}
                  currentUser={currentUser}
                  initialQuery={marketQuery}
                  initialCatTab={marketInitialTab}
                  initialReserveItem={pendingReserveItem}
                  hasMoreMaterials={materials.length >= productsLimit}
                  onLoadMoreMaterials={() => setProductsLimit((n) => n + 20)}
                  onClearInitialReserve={() => setPendingReserveItem(null)}
                  onOpenExperts={() => {
                    setAdminEmbeddedPage('experts');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  onOrderMaterial={handleOrderMaterial}
                  onContactSeller={(mat) =>
                    void handleStartConversation({
                      partnerProviderId: mat.sellerId,
                      subject: `${tx(lang, 'Marché', 'Zando', 'Market', 'Soko')} : ${mat.name}`,
                      contextType: 'MARCHE',
                    })
                  }
                  onRequestSellerQuote={(mat) => {
                    const seller = providers.find((p) => p.id === mat.sellerId);
                    if (seller) {
                      setQuoteFlowProvider(seller);
                    } else {
                      void handleStartConversation({
                        partnerProviderId: mat.sellerId,
                        subject: `${tx(lang, 'Devis Matériaux', 'Devis ya Bisaleli', 'Materials Quote', 'Bei ya Vifaa')} : ${mat.name}`,
                        contextType: 'MARCHE',
                      });
                    }
                  }}
                  onBecomeSeller={() => setAdminEmbeddedPage('profile')}
                  onMachineryBooked={() => void fetchBootstrap()}
                  onOpenSubscription={(planId) => {
                    if (planId) setSelectedSubPlanId(planId);
                    void handleEnterAdminClientMode({ tab: 'subscription' });
                  }}
                />
              )}

              {adminEmbeddedPage === 'ciel-ouvert' && (
                <CielOuvertMarketView
                  currentUser={currentUser}
                  isAdmin
                  onRequireAuth={() => setAdminEmbeddedPage('profile')}
                  onSellerUpgraded={(nextUser, nextProv) => {
                    setCurrentUser(nextUser);
                    if (nextProv) setCurrentProvider(nextProv);
                    void fetchBootstrap();
                  }}
                  onStartConversation={(vendor) =>
                    void handleStartConversation({
                      partnerProviderId: vendor.id,
                      subject: `Ciel Ouvert · ${vendor.name}`,
                      contextType: 'VENDEUR',
                    })
                  }
                  onOpenSubscription={(planId) => {
                    if (planId) setSelectedSubPlanId(planId);
                    void handleEnterAdminClientMode({ tab: 'subscription' });
                  }}
                />
              )}

              {adminEmbeddedPage === 'profile' && (
                <ProfileAuthView
                  departments={departments}
                  currentUser={currentUser}
                  initialAuthMode={authInitialMode}
                  initialUpgradeMode={upgradeMode}
                  onAuthenticated={handleAuthenticated}
                  onUserUpdated={setCurrentUser}
                  onLogout={handleLogout}
                  onOpenSubscription={() => void handleEnterAdminClientMode({ tab: 'subscription' })}
                  onViewPublicProfile={handleSelectExpert}
                  onOpenJobs={() => {
                    setSelectedJob(null);
                    void handleEnterAdminClientMode({ tab: 'jobs' });
                  }}
                  onOpenJobsPublish={() => void handleEnterAdminClientMode({ tab: 'jobs' })}
                  onOpenOrders={() => void handleEnterAdminClientMode({ tab: 'orders' })}
                  onOpenEspace={() => void handleEnterAdminClientMode({ tab: 'espace' })}
                  onOpenConversations={() => {
                    setActiveConversation(null);
                    setShowConversations(true);
                  }}
                  onOpenSos={() => handleOpenSos({ service: tr.app_profile_intervention })}
                  onOpenConditions={() => void handleEnterAdminClientMode({ tab: 'conditions' })}
                  onOpenSettings={() => void handleEnterAdminClientMode({ tab: 'settings' })}
                  onDataChanged={() => void fetchBootstrap()}
                  onEmployeeLogin={(session) => {
                    setEmployeeSession(session);
                    setAdminEmbeddedPage(null);
                    setActiveTab('profile');
                  }}
                  globalMessage={globalMessage}
                  inscriptionsConfig={r32InscriptionsConfig}
                />
              )}

              {adminEmbeddedPage === 'wallet' && (
                <div className="max-w-4xl mx-auto px-4 lg:px-8 py-6">
                  <NayoWalletDebtModule
                    currentUser={currentUser}
                    isAdmin
                    onOpenSubscription={(planId) => {
                      if (planId) setSelectedSubPlanId(planId);
                      void handleEnterAdminClientMode({ tab: 'subscription' });
                    }}
                  />
                </div>
              )}
            </main>
          </div>
        )}

        <AdminBottomBar
          activeTarget={adminEmbeddedPage || 'admin'}
          onSelect={(target) => setAdminEmbeddedPage(target === 'admin' ? null : target)}
        />
        <NayoAssistantChat
          aboveBottomBar
          assistantConfig={r32AssistantConfig}
          onOpenAuth={() => void handleEnterAdminClientMode({ tab: 'profile' })}
          onOpenConditions={() => void handleEnterAdminClientMode({ tab: 'conditions' })}
        />
        {sharedModals}
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#F5F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors pb-24 lg:pb-0">
      {showIconSplash && !isLocked && (
        <IntroIconSplash onComplete={handleIconSplashComplete} />
      )}
      {!showIconSplash && showSplash && !isLocked && (
        <div
          role="dialog"
          aria-label={tr.splash_title}
          className="fixed inset-0 z-[120] bg-[#071A3E] flex flex-col justify-between overflow-hidden pt-safe pb-safe"
        >
          <img
            src={splashPhotoSrc}
            alt={prioritySplash.title || tr.splash_title}
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#071A3E]/95 via-[#071A3E]/55 to-[#071A3E]/40" />

          <div className="relative z-10 flex items-center justify-between px-4 sm:px-8 pt-5">
            <div className="inline-flex items-center gap-2.5 bg-[#071A3E]/85 backdrop-blur-md px-3 sm:px-4 py-2 sm:py-2.5 rounded-2xl border border-white/20 shadow-xl">
              <NayoLivingLogo size="splash" variant="splash" showText={true} />
            </div>

            <button
              type="button"
              onClick={() => setShowSplash(false)}
              className="px-4 py-2 rounded-xl bg-white/15 hover:bg-white/25 backdrop-blur-md text-white text-xs font-extrabold border border-white/25 transition-colors"
            >
              {tr.splash_skip}
            </button>
          </div>

          <div className="relative z-10 px-6 pb-10 sm:pb-14 max-w-2xl mx-auto w-full text-center space-y-4">
            <div className="space-y-3">
              <NayoWaveSlogan text={tr.splash_tagline} />
              {prioritySplash.title && (
                <p className="text-sm sm:text-lg font-bold text-[#FFC107] drop-shadow">
                  {prioritySplash.title}
                </p>
              )}
            </div>

            {splashSafeLink && (
              <div>
                <a
                  href={splashSafeLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setShowSplash(false)}
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-display font-black text-sm shadow-lg transition-colors"
                >
                  {tr.splash_discover}
                </a>
              </div>
            )}

            <div className="w-48 h-1 bg-white/25 rounded-full mx-auto overflow-hidden">
              <div
                className="h-full bg-[#FFC107] rounded-full transition-all duration-[3900ms] ease-linear w-full"
                style={{ animation: 'none' }}
              />
            </div>
          </div>
        </div>
      )}
      {isViewOnly && (
        <div
          data-allow-view-only="true"
          className="bg-amber-500 text-[#071A3E] px-4 py-2 text-center text-xs sm:text-sm font-extrabold border-b border-amber-600/30 z-40"
          dir={String(lang) === 'ar' ? 'rtl' : 'ltr'}
        >
          👁️ {effectiveCountryInfo.flag} {effectiveCountryInfo.name} — {blockCopy.viewOnlyBanner}
        </div>
      )}
      {!isLocked && (
        <TopBar
          activeTab={activeTab}
          onNavigate={navigateTo}
          onOpenAuth={(mode) => {
            if (isViewOnlyRef.current) {
              setViewOnlyBlockedOpen(true);
              return;
            }
            setAuthDrawerMode(mode);
            setAuthDrawerOpen(true);
          }}
          onScrollHomeSection={handleScrollHomeSection}
          onOpenConversations={() => {
            if (isViewOnlyRef.current) {
              setViewOnlyBlockedOpen(true);
              return;
            }
            if (!currentUser) {
              setAuthDrawerMode('client');
              setAuthDrawerOpen(true);
              return;
            }
            setActiveConversation(null);
            setShowConversations(true);
          }}
          currentUser={currentUser}
          siteSettings={siteSettings}
          partners={partners}
          detectedCityLabel={detectedCityLabel}
          onChangeCityLabel={(next) => {
            setDetectedCityLabel(next);
            setCityManuallySelected(true);
            if (next.toLowerCase().includes('lubumbashi')) {
              setReferenceProvince('Haut-Katanga');
              setReferenceCommune('Lubumbashi');
            } else if (next.toLowerCase().includes('goma')) {
              setReferenceProvince('Nord-Kivu');
              setReferenceCommune('Goma');
            } else {
              setReferenceProvince('Kinshasa');
              setReferenceCommune('Gombe');
            }
          }}
          onEnterStandby={() => {
            setShowSplash(false);
            setShowStandby(true);
          }}
          locked={false}
        />
      )}

      {!isLocked && bootstrapLoadError && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 text-red-900 px-4 py-2.5 text-xs sm:text-sm"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{bootstrapLoadError}</span>
            </div>
            <button
              type="button"
              onClick={() => void fetchBootstrap()}
              className="px-3 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold transition-colors"
            >
              Réessayer
            </button>
          </div>
        </div>
      )}

      {securityBlockedMsg && (
        <div className="fixed inset-0 z-[100] bg-[#071A3E]/95 text-white flex items-start sm:items-center justify-center p-6 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="max-w-md w-full rounded-3xl bg-red-600/95 border-2 border-white/30 p-7 text-center space-y-4 shadow-2xl my-auto">
            <ShieldAlert className="w-12 h-12 mx-auto text-white" />
            <h2 className="font-display font-black text-2xl">Accès refusé. Compte bloqué.</h2>
            <p className="text-sm text-red-50 font-semibold">{securityBlockedMsg}</p>
            <p className="text-xs text-red-100">
              Votre tentative a été bloquée par la sécurité automatique de NAYOPRO. Contactez le support NAYOPRO pour réexamen.
            </p>
          </div>
        </div>
      )}

      {isAdminInClientPreview && (
        <div
          data-client-preview-banner="true"
          className="sticky top-0 z-50 bg-[#FFC107] text-[#071A3E] border-b-2 border-[#071A3E] px-4 py-2.5 pt-safe shadow-lg"
        >
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[#071A3E] text-[#FFC107] text-[11px] font-black uppercase tracking-wide w-fit">
                Mode Client (aperçu Admin)
              </span>
              <span className="text-xs font-extrabold">
                Simulation sécurisée (TEST) — 0 commande réelle · 0 paiement réel · 0 notification prestataire
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => navigateTo('market')}
                className="px-3 py-1.5 rounded-xl bg-white hover:bg-slate-100 text-[#071A3E] border border-[#071A3E]/30 text-xs font-extrabold transition-colors"
              >
                Commander comme un client (Test)
              </button>
              <button
                type="button"
                onClick={() => {
                  void api.clientPreviewDeleteTestOrders().catch(() => {});
                }}
                className="px-3 py-1.5 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-950 border border-red-800/30 text-xs font-extrabold transition-colors"
              >
                Effacer les tests
              </button>
              <button
                type="button"
                onClick={handleReturnToAdminMode}
                className="px-4 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-xs font-black shadow-md transition-colors"
              >
                Quitter le mode Client → Retour Admin
              </button>
            </div>
          </div>
        </div>
      )}

      {currentUser?.suspended && currentUser.role !== 'ADMIN' && (
        <div className="bg-red-600 text-white px-4 py-3 text-center text-xs sm:text-sm font-black flex items-center justify-center gap-2 shadow-md">
          <ShieldAlert className="w-5 h-5 shrink-0" />
          <span>Compte Bloqué - Tentative de fraude</span>
        </div>
      )}

      {navAuthNotice && !isLocked && (
        <div className="bg-[#071A3E] text-white border-b-2 border-[#00C2A8] px-4 py-2.5 shadow-md">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3 text-xs font-bold">
            <span className="inline-flex items-center gap-2 text-[#FFC107]">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              {navAuthNotice}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAuthDrawerMode('client');
                  setAuthDrawerOpen(true);
                  setNavAuthNotice(null);
                }}
                className="px-3 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] font-black text-xs"
              >
                M&apos;inscrire Client
              </button>
              <button
                type="button"
                onClick={() => setNavAuthNotice(null)}
                className="p-1 text-slate-300 hover:text-white"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {!isLocked && currentUser?.role !== 'ADMIN' && (
        <SubscriptionTickerBanner
          subscriptionConfig={subscriptionConfig}
          appSettings={appSettingsState}
          adZonePricing={adZonePricing}
          paymentNumbers={subscriptionConfig.paymentNumbers || appSettingsState?.paymentNumbers}
          onOpenSubscription={(opts) => {
            setStandbySubTier(opts?.tier);
            navigateTo('subscription');
          }}
          onOpenPubs={() => navigateTo('espace-pro')}
          onOpenBibliotheque={() => navigateTo('bibliotheque')}
          onOpenMarket={() => navigateTo('market')}
          globalMessage={globalMessage}
          latestBroadcast={r32BandeAnnonces?.latestMessage || undefined}
        />
      )}

      {!isLocked && currentUser?.warned55At && !dismissedInactivityBanner && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 text-xs text-amber-950 font-semibold">
            <span className="inline-flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              {tx(
                lang,
                "Rappel NAYOPRO : votre compte était inactif depuis plus de 55 jours. Votre connexion d'aujourd'hui le maintient actif pour les 60 prochains jours.",
                'Likebisi ya NAYOPRO : compte na yo esalaki mikolo 55 te. Kokota lelo ebateli yango mikolo 60 mosusu.',
                'NAYOPRO Reminder: your account was inactive for over 55 days. Logging in today keeps it active for the next 60 days.',
                'Ukumbusho wa NAYOPRO: akaunti yako haikutumika kwa siku 55+. Kuingia leo kunaiweka hai kwa siku 60 zijazo.'
              )}
            </span>
            <button
              type="button"
              onClick={() => setDismissedInactivityBanner(true)}
              className="p-1 text-amber-700 hover:text-amber-950"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        <>
            {activeTab === 'home' && (
              <HomeView
                currentUser={currentUser}
                departments={departments}
                experts={activeExperts}
                materials={materials}
                partners={partners}
                billboardAds={billboardAds}
                hasMoreAds={billboardAds.length >= adsLimit}
                onLoadMoreAds={() => setAdsLimit((n) => n + 20)}
                cmsPublicContents={cmsPublicContents}
                visitorZone={visitorZone}
                onAdViewed={handleAdViewedCountUpdated}
                isAdmin={Boolean(isAuthenticatedAdmin && !inAdminClientMode)}
                onDeleteAd={async (ad) => {
                  await deleteBillboardAdOnline(ad.id);
                  await api.adminDeleteAd(ad.id).catch(() => null);
                  markAdIdLocallyDeleted(ad.id);
                  setBillboardAds((prev) => prev.filter((item) => item.id !== ad.id));
                }}
                siteSettings={siteSettings}
                panneauEtat={r32PanneauEtat}
                partenairesConfig={r32PartenairesConfig}
                maxPriceFilter={maxPriceFilter}
                referenceProvince={referenceProvince}
                referenceCommune={referenceCommune}
                onSearchSubmit={(q, target, deptId, prov, comm) => {
                  if (prov) {
                    setSearchProvince(prov);
                    setReferenceProvince(prov);
                  }
                  if (comm) {
                    setSearchCommune(comm);
                    setReferenceCommune(comm);
                  }
                  if (target === 'market') {
                    setMarketInitialTab('Tout');
                    setMarketQuery(q);
                    navigateTo('market', 'marche');
                  } else if (target === 'jobs') {
                    setSelectedJob(null);
                    navigateTo('jobs', 'emploi');
                  } else {
                    setExpertQuery(q);
                    setExpertDeptId(deptId || 'all');
                    navigateTo('experts', 'experts');
                  }
                }}
                onNavigateBlock={(block, focusId) => {
                  if (block === 'market') {
                    setMarketQuery('');
                    setMarketInitialTab(focusId === 'louer' ? 'Location Grue' : 'Tout');
                  }
                  if (block === 'experts') {
                    setExpertQuery('');
                    setExpertDeptId('all');
                  }
                  if (block === 'jobs') setSelectedJob(null);
                  if (block === 'depts-services') setDeptsBrowserModeLabel(undefined);
                  navigateTo(block, focusId);
                }}
                onOpenDeptsServices={(label) => {
                  setDeptsBrowserModeLabel(label);
                  navigateTo('depts-services', 'depts');
                }}
                onOpenProblemPhoto={() => setShowProblemModal(true)}
                onSelectExpert={handleSelectExpert}
                onReserveMarketItem={(mat) => {
                  setPendingReserveItem(mat);
                  setMarketInitialTab('Tout');
                  navigateTo('market', 'marche');
                }}
                onOpenAuthMode={(mode, focusId) => {
                  if (!currentUser && (mode === 'client' || mode === 'login')) {
                    setAuthDrawerMode(mode);
                    setAuthDrawerOpen(true);
                    return;
                  }
                  setAuthInitialMode(mode);
                  setUpgradeMode(null);
                  navigateTo('profile', focusId);
                }}
                onOpenSubscription={(planId) => {
                  if (planId) setSelectedSubPlanId(planId);
                  navigateTo('subscription');
                }}
              />
            )}

            {activeTab === 'depts-services' && (
              <div className="max-w-4xl mx-auto px-4 lg:px-8 py-6">
                <DepartmentsServicesBrowser
                  departments={departments}
                  providers={safeProviders.filter((p) => p.subscriptionStatus === 'ACTIF')}
                  modeLabel={deptsBrowserModeLabel}
                  onClose={() => navigateTo('home')}
                  onSelectProvider={handleSelectExpert}
                />
              </div>
            )}

            {activeTab === 'espace-pro' &&
              (currentUser && (currentUser.role === 'PRESTATAIRE' || currentUser.role === 'ENTREPRISE') ? (
                <ProviderCompanyDashboard
                  currentUser={currentUser}
                  adZonePricing={adZonePricing}
                  onOpenSubscription={() => navigateTo('subscription')}
                  onViewPublicProfile={handleSelectExpert}
                  onOpenJobsPublish={() => navigateTo('jobs')}
                  onOpenConversations={() => {
                    setActiveConversation(null);
                    setShowConversations(true);
                  }}
                  onOpenSos={() => handleOpenSos({ service: 'Espace NAYOPRO' })}
                  onDataChanged={() => void fetchBootstrap()}
                  onUserUpdated={setCurrentUser}
                  onLogout={handleLogout}
                />
              ) : (
                <EspaceProLandingView
                  currentUser={currentUser}
                  onLogin={() => {
                    setAuthDrawerMode('login');
                    setAuthDrawerOpen(true);
                  }}
                  onRegister={() => {
                    setAuthDrawerMode('client');
                    setAuthDrawerOpen(true);
                  }}
                  onOpenUpgrade={(mode) => handleOpenUpgrade(mode)}
                  onOpenEspaceNayo={() => navigateTo('espace')}
                />
              ))}

            {activeTab === 'espace' && (
              <EspaceNayoView
                posts={espacePosts}
                currentUser={currentUser}
                currency={currency}
                exchangeRates={exchangeRates}
                onPostUpdated={(updated) =>
                  setEspacePosts((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
                }
                onPostCreated={(created) => setEspacePosts((prev) => [created, ...prev])}
                onRequireAuth={() => {
                  setAuthDrawerMode('client');
                  setAuthDrawerOpen(true);
                }}
              />
            )}

            {activeTab === 'market' && (
              <MarketView
                materials={materials}
                machineryFleet={machineryFleet}
                currentUser={currentUser}
                initialQuery={marketQuery}
                initialCatTab={marketInitialTab}
                initialReserveItem={pendingReserveItem}
                hasMoreMaterials={materials.length >= productsLimit}
                onLoadMoreMaterials={() => setProductsLimit((n) => n + 20)}
                onClearInitialReserve={() => setPendingReserveItem(null)}
                onOpenExperts={() => navigateTo('experts')}
                onOrderMaterial={handleOrderMaterial}
                onContactSeller={(mat) =>
                  void handleStartConversation({
                    partnerProviderId: mat.sellerId,
                    subject: `${tx(lang, 'Marché', 'Zando', 'Market', 'Soko')} : ${mat.name}`,
                    contextType: 'MARCHE',
                  })
                }
                onRequestSellerQuote={(mat) => {
                  const seller = providers.find((p) => p.id === mat.sellerId);
                  if (seller) {
                    setQuoteFlowProvider(seller);
                  } else {
                    void handleStartConversation({
                      partnerProviderId: mat.sellerId,
                      subject: `${tx(lang, 'Devis Matériaux', 'Devis ya Bisaleli', 'Materials Quote', 'Bei ya Vifaa')} : ${mat.name}`,
                      contextType: 'MARCHE',
                    });
                  }
                }}
                onBecomeSeller={() => handleOpenUpgrade('seller', 'vendeur')}
                onMachineryBooked={() => void fetchBootstrap()}
                onOpenSubscription={(planId) => {
                  if (planId) setSelectedSubPlanId(planId);
                  navigateTo('subscription');
                }}
              />
            )}

            {activeTab === 'ciel-ouvert' && (
              <CielOuvertMarketView
                currentUser={currentUser}
                isAdmin={Boolean(
                  isFounderAdminEmail(currentUser?.email) || currentUser?.role === 'ADMIN'
                )}
                onGoHome={() => navigateTo('home', 'accueil')}
                onRequireAuth={() => {
                  keepCielOuvertOnAuthRef.current = true;
                  setAuthDrawerMode(currentUser ? 'login' : 'client');
                  setAuthDrawerOpen(true);
                }}
                onSellerUpgraded={(nextUser, nextProv) => {
                  setCurrentUser(nextUser);
                  if (nextProv) setCurrentProvider(nextProv);
                  void fetchBootstrap();
                }}
                onStartConversation={(vendor) =>
                  void handleStartConversation({
                    partnerProviderId: vendor.id,
                    subject: `Ciel Ouvert · ${vendor.name}`,
                    contextType: 'VENDEUR',
                  })
                }
                onOpenSubscription={(planId) => {
                  if (planId) setSelectedSubPlanId(planId);
                  navigateTo('subscription');
                }}
              />
            )}

            {activeTab === 'experts' && (
              <ExpertsView
                departments={departments}
                experts={activeExperts}
                currentUser={currentUser}
                initialQuery={expertQuery}
                initialDepartmentId={expertDeptId}
                initialProvince={searchProvince}
                initialCommune={searchCommune}
                userGps={userGps}
                referenceProvince={referenceProvince}
                referenceCommune={referenceCommune}
                gpsStatus={gpsStatus}
                onRequestGps={requestUserGps}
                onChangeReferenceProvince={setReferenceProvince}
                onChangeReferenceCommune={setReferenceCommune}
                externalFocusExpertId={mapFocusExpertId}
                externalRouteExpertId={mapRouteExpertId}
                externalActionNonce={mapActionNonce}
                onSelectExpert={handleSelectExpert}
                onBecomeExpert={() => handleOpenUpgrade('expert')}
                hasMoreExperts={activeExperts.length >= expertsLimit}
                onLoadMoreExperts={() => setExpertsLimit((n) => n + 20)}
                expertProducts={expertProducts}
                onAddExpertProduct={(product) => setExpertProducts((prev) => [product, ...prev])}
                materials={materials}
                partners={partners}
                onOpenSubscription={(planId) => {
                  if (planId) setSelectedSubPlanId(planId);
                  navigateTo('subscription');
                }}
              />
            )}

            {activeTab === 'companies' && (
              <CompaniesView
                companies={activeCompanies}
                onSelectCompany={handleSelectExpert}
                onContactCompany={(comp) =>
                  void handleStartConversation({
                    partnerProviderId: comp.id,
                    subject: `${tr.nav_companies} : ${comp.name}`,
                    contextType: 'ENTREPRISE',
                  })
                }
                onOpenMarket={() => navigateTo('market')}
                onOpenJobs={() => {
                  setSelectedJob(null);
                  navigateTo('jobs');
                }}
                onBecomeCompany={() => handleOpenUpgrade('company')}
              />
            )}

            {activeTab === 'jobs' && (
              <JobsView
                jobs={jobs}
                cvs={cvs}
                hasMoreCvs={cvs.length >= cvsLimit}
                onLoadMoreCvs={() => setCvsLimit((n) => n + 20)}
                initialSelectedJob={selectedJob}
                currentUser={currentUser}
                currentProvider={currentProvider}
                onUserUpdated={setCurrentUser}
                onGoToSubscription={() => navigateTo('subscription')}
                onGoToProfile={() => handleOpenUpgrade('company')}
                onJobSubmitted={() => void fetchBootstrap()}
              />
            )}

            {activeTab === 'orders' && (
              <OrdersView
                currentUser={currentUser}
                siteSettings={siteSettings}
                onRequireAuth={() => {
                  setAuthDrawerMode('client');
                  setAuthDrawerOpen(true);
                }}
                onOpenSearch={() => navigateTo('experts')}
                onOpenConversations={() => {
                  setActiveConversation(null);
                  setShowConversations(true);
                }}
                onOpenSos={() => handleOpenSos({ service: tr.app_orders_quotes_invoices })}
              />
            )}

            {activeTab === 'profile' && (
              employeeSession ? (
                <EmployeeWorkspaceView
                  session={employeeSession}
                  onLogout={() => {
                    clearSavedEmployeeSession();
                    setEmployeeSession(null);
                    navigateTo('home');
                  }}
                />
              ) : (
                <ProfileAuthView
                  departments={departments}
                  currentUser={currentUser}
                  initialAuthMode={authInitialMode}
                  initialUpgradeMode={upgradeMode}
                  onAuthenticated={handleAuthenticated}
                  onUserUpdated={setCurrentUser}
                  onLogout={handleLogout}
                  onOpenSubscription={() => navigateTo('subscription')}
                  onViewPublicProfile={handleSelectExpert}
                  onOpenJobs={() => {
                    setSelectedJob(null);
                    navigateTo('jobs');
                  }}
                  onOpenJobsPublish={() => navigateTo('jobs')}
                  onOpenOrders={() => navigateTo('orders')}
                  onOpenEspace={() => navigateTo('espace')}
                  onOpenConversations={() => {
                    setActiveConversation(null);
                    setShowConversations(true);
                  }}
                  onOpenSos={() => handleOpenSos({ service: tr.app_profile_intervention })}
                  onOpenConditions={() => navigateTo('conditions')}
                  onOpenSettings={() => navigateTo('settings')}
                  onDataChanged={() => void fetchBootstrap()}
                  onEmployeeLogin={(session) => {
                    setEmployeeSession(session);
                    setActiveTab('profile');
                  }}
                  globalMessage={globalMessage}
                  inscriptionsConfig={r32InscriptionsConfig}
                />
              )
            )}

            {activeTab === 'settings' && (
              <SettingsDrawerView
                onBackHome={() => navigateTo('home')}
                onOpenConditions={() => navigateTo('conditions')}
                onOpenPrivacy={() => navigateTo('privacy')}
              />
            )}

            {activeTab === 'help' && (
              <HelpDrawerView
                siteSettings={siteSettings}
                onBackHome={() => navigateTo('home')}
              />
            )}

            {activeTab === 'about' && (
              <AboutDrawerView
                onBackHome={() => navigateTo('home')}
                onOpenDeptsServices={() => {
                  setDeptsBrowserModeLabel(undefined);
                  navigateTo('depts-services');
                }}
              />
            )}

            {activeTab === 'privacy' && (
              <PrivacyDrawerView onBackHome={() => navigateTo('home')} />
            )}

            {activeTab === 'conditions' && (
              <ConditionsPage
                siteSettings={siteSettings}
                onBackHome={() => navigateTo('home')}
                onContinueToAuth={() => navigateTo('profile')}
              />
            )}

            {activeTab === 'verify-invoice' && <InvoiceVerifyView />}

            {activeTab === 'subscription' && (
              <SubscriptionPage
                currentUser={currentUser}
                currentProvider={currentProvider}
                subscriptionConfig={subscriptionConfig}
                appSettings={appSettingsState}
                paymentNumbers={subscriptionConfig.paymentNumbers || appSettingsState?.paymentNumbers}
                onProofSubmitted={(updated) => {
                  setCurrentProvider(updated);
                  void fetchBootstrap();
                }}
                onGoToProfile={() => navigateTo('profile')}
                initialTier={standbySubTier}
                initialPlanId={selectedSubPlanId}
                globalMessage={globalMessage}
              />
            )}

            {activeTab === 'stripe-return' && (
              <StripeReturnPage
                currentUser={currentUser}
                onActivated={({ user, provider }) => {
                  if (user) {
                    setCurrentUser((prev) => (prev ? { ...prev, ...user } : user));
                  }
                  if (provider) {
                    setCurrentProvider(provider);
                  }
                  void fetchBootstrap();
                }}
                onGoToSubscription={() => {
                  if (typeof window !== 'undefined') {
                    window.history.pushState(null, '', '/#abonnement');
                    setCurrentPathname('/');
                  }
                  navigateTo('subscription');
                }}
                onGoToProfile={() => {
                  if (typeof window !== 'undefined') {
                    window.history.pushState(null, '', '/#profil');
                    setCurrentPathname('/');
                  }
                  navigateTo('profile');
                }}
                onGoHome={() => {
                  if (typeof window !== 'undefined') {
                    window.history.pushState(null, '', '/');
                    setCurrentPathname('/');
                  }
                  navigateTo('home');
                }}
              />
            )}

            {activeTab === 'contact' && <ContactView />}

            {activeTab === 'bibliotheque' && (
              <BibliothequeView
                onBackToMain={() => navigateTo('home')}
                onOpenCommunaute={(theme) => {
                  setCommunauteThemeFilter(theme || null);
                  navigateTo('communaute');
                }}
                onOpenMarket={() => navigateTo('market')}
                onOpenEspaceNayo={() => navigateTo('espace')}
                isAdmin={Boolean(isAuthenticatedAdmin && !inAdminClientMode)}
                currentUserEmail={currentUser?.email || ''}
              />
            )}

            {activeTab === 'communaute' && (
              <CommunauteView
                onBackToMain={() => navigateTo('home')}
                onNavigateBibliotheque={() => navigateTo('bibliotheque')}
                onNavigateMarket={() => navigateTo('market')}
                onNavigateEspaceNayo={() => navigateTo('espace')}
                providers={safeProviders}
                initialThemeFilter={communauteThemeFilter}
                currentUserName={currentUser?.name || ''}
                isAdmin={Boolean(isAuthenticatedAdmin && !inAdminClientMode)}
              />
            )}
        </>
      </main>

      {!isLocked && (
        <Footer
          onNavigate={navigateTo}
          siteSettings={siteSettings}
          siteVersion={runtimeConfig.version_site}
          locked={false}
        />
      )}
      {!isLocked && <BottomNav activeTab={activeTab} onNavigate={navigateTo} />}

      {!isLocked && (
        <NayoAssistantChat
          assistantConfig={r32AssistantConfig}
          onOpenAuth={() => navigateTo('profile')}
          onOpenConditions={() => navigateTo('conditions')}
        />
      )}

      {sharedModals}

      {viewOnlyBlockedOpen && (
        <div
          data-allow-view-only="true"
          className="fixed inset-0 z-[220] bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain"
          dir={String(lang) === 'ar' ? 'rtl' : 'ltr'}
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 border-2 border-amber-500 rounded-3xl p-6 sm:p-7 text-center shadow-2xl space-y-4 my-auto">
            <div className="w-14 h-14 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto text-2xl">
              👁️
            </div>
            <h3 className="font-display font-black text-xl text-[#071A3E] dark:text-white">
              {blockCopy.viewOnlyTitle}
            </h3>
            <p className="text-sm font-bold text-slate-700 dark:text-slate-200 leading-relaxed">
              {blockCopy.viewOnlyBody}
            </p>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              {effectiveCountryInfo.flag} {effectiveCountryInfo.name} ({effectiveCountryInfo.code})
            </p>
            <button
              type="button"
              data-allow-view-only="true"
              onClick={() => setViewOnlyBlockedOpen(false)}
              className="w-full py-3 rounded-xl bg-[#071A3E] text-[#FFC107] font-display font-black text-sm hover:opacity-95 transition-opacity"
            >
              {blockCopy.closeLabel}
            </button>
          </div>
        </div>
      )}

      {!isLocked && !isBlockedTotal && <CountryLanguageEntryModal />}

      {!isLocked &&
        currentUser &&
        currentUser.role !== 'ADMIN' &&
        !isClientPreviewUser(currentUser) &&
        !phoneFixModalDismissed &&
        needsIncompletePhoneFix(currentUser) && (
          <IncompletePhoneFixModal
            user={currentUser}
            provider={currentProvider}
            onUpdated={(updatedUser, updatedProvider) => {
              setCurrentUser(updatedUser);
              if (updatedProvider !== undefined) {
                setCurrentProvider(updatedProvider);
              }
              setPhoneFixModalDismissed(false);
              void fetchBootstrap();
            }}
            onLater={() => setPhoneFixModalDismissed(true)}
          />
        )}
    </div>
  );
}

export default function App() {
  const [exchangeRates, setExchangeRates] = useState<ExchangeRates>(DEFAULT_EXCHANGE_RATES);

  return (
    <CountryLanguageProvider>
      <CurrencyProvider rates={exchangeRates}>
        <AppContent exchangeRates={exchangeRates} onRatesUpdated={setExchangeRates} />
      </CurrencyProvider>
    </CountryLanguageProvider>
  );
}
