import React, { useEffect, useState } from 'react';
import {
  Briefcase,
  Building2,
  ChevronRight,
  Download,
  FileText,
  Globe,
  HelpCircle,
  Home,
  Info,
  KeyRound,
  LayoutGrid,
  Mail,
  Menu,
  MessageCircle,
  MessageSquareText,
  Moon,
  Phone,
  Radio,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  User,
  Wallet,
  WifiOff,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import {
  applyRemoteFestiveAnnouncementCache,
  getFestiveAnnouncement,
  resolveEffectiveSlogan,
  subscribeFestiveAnnouncementOnline,
  type FestiveAnnouncementConfig,
} from '../lib/adminLiveBridge.ts';
import {
  isCielOuvertClientOpen,
  subscribeCielOuvertOnline,
} from '../lib/cielOuvertSync.ts';
import { FestiveBanner } from './FestiveBanner.tsx';
import { NayoLivingLogo } from './NayoLivingLogo.tsx';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { CurrencySelector } from '../lib/currency.tsx';
import { useLanguage, tx } from '../lib/i18n.tsx';
import {
  LANGUES_INTERIEUR_OPTIONS,
  changerLangueInterieur,
} from '../lib/languesConfig.ts';
import { useCountryLanguage } from '../lib/countryLanguageContext.tsx';
import { usePWAInstall } from '../lib/usePWAInstall.ts';
import type { PartnerItem, SiteSettings, UserAccount } from '../types.ts';

export type MainTab =
  | 'home'
  | 'market'
  | 'ciel-ouvert'
  | 'experts'
  | 'depts-services'
  | 'espace-pro'
  | 'companies'
  | 'jobs'
  | 'espace'
  | 'orders'
  | 'profile'
  | 'settings'
  | 'help'
  | 'about'
  | 'privacy'
  | 'contact'
  | 'subscription'
  | 'stripe-return'
  | 'conditions'
  | 'verify-invoice'
  | 'bibliotheque'
  | 'communaute';

interface TopBarProps {
  activeTab: MainTab;
  onNavigate: (tab: MainTab, focusId?: string) => void;
  onOpenAuth?: (mode: 'client' | 'login') => void;
  onScrollHomeSection?: (sectionId: string) => void;
  onOpenConversations?: () => void;
  currentUser: UserAccount | null;
  siteSettings?: SiteSettings;
  partners?: PartnerItem[];
  locked?: boolean;
  detectedCityLabel?: string;
  onChangeCityLabel?: (city: string) => void;
  onEnterStandby?: () => void;
}

const KINSHASA_ZONES_QUICK = [
  'Kinshasa - RDC',
  'Kinshasa - Gombe',
  'Kinshasa - Bandal',
  'Kinshasa - Matonge',
  'Kinshasa - Kintambo',
  'Kinshasa - Limete',
  'Kinshasa - Ngaliema',
  'Kinshasa - Lemba',
] as const;

export const TopBar: React.FC<TopBarProps> = ({
  activeTab,
  onNavigate,
  onOpenAuth,
  onOpenConversations,
  currentUser,
  siteSettings,
  locked = false,
  detectedCityLabel = 'Kinshasa - RDC',
  onChangeCityLabel,
  onEnterStandby,
}) => {
  const { isInstalled, isIOS, install } = usePWAInstall();
  const { lang, setLang, t, tr, lightMode, setLightMode, darkMode, setDarkMode, weakConnection } = useLanguage();
  const { country, openEntryWizard } = useCountryLanguage();
  const visibleLangs = LANGUES_INTERIEUR_OPTIONS;
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showCityModal, setShowCityModal] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [cielOuvertActive, setCielOuvertActive] = useState(false);

  useEffect(() => {
    let active = true;
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);

    const checkState = () => {
      api
        .getCielOuvertState()
        .then((res) => {
          if (!active || !res?.schedule) return;
          setCielOuvertActive(
            !res.closed && isCielOuvertClientOpen(res.schedule, res.marketWindow)
          );
        })
        .catch(() => {});
    };

    const unsubRealtime = subscribeCielOuvertOnline(({ schedule, marketWindow }) => {
      if (!active) return;
      setCielOuvertActive(isCielOuvertClientOpen(schedule, marketWindow));
    });

    checkState();

    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      active = false;
      unsubRealtime();
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const [effectiveSlogan, setEffectiveSlogan] = useState<string>(() => resolveEffectiveSlogan(lang));

  useEffect(() => {
    setEffectiveSlogan(resolveEffectiveSlogan(lang));
    const handleSloganUpdated = () => {
      setEffectiveSlogan(resolveEffectiveSlogan(lang));
    };
    window.addEventListener('nayopro_slogan_updated', handleSloganUpdated);
    window.addEventListener('storage', handleSloganUpdated);
    return () => {
      window.removeEventListener('nayopro_slogan_updated', handleSloganUpdated);
      window.removeEventListener('storage', handleSloganUpdated);
    };
  }, [lang]);

  const [festiveBanner, setFestiveBanner] = useState<FestiveAnnouncementConfig>(() =>
    getFestiveAnnouncement()
  );

  useEffect(() => {
    let cancelled = false;
    const syncFestive = () => {
      setFestiveBanner(getFestiveAnnouncement());
    };
    let lastR32FetchAt = 0;
    const R32_VISIBILITY_COOLDOWN_MS = 5 * 60_000;
    const refreshFromServer = () => {
      lastR32FetchAt = Date.now();
      void api
        .getPublicR32Settings()
        .then((res) => {
          if (cancelled || !res?.bundle?.fetes_annonces) return;
          const remote = applyRemoteFestiveAnnouncementCache(res.bundle.fetes_annonces);
          setFestiveBanner(remote);
        })
        .catch(() => {});
    };
    refreshFromServer();
    const onVisibility = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastR32FetchAt >= R32_VISIBILITY_COOLDOWN_MS
      ) {
        refreshFromServer();
      }
    };
    window.addEventListener('nayopro_festive_announcement_updated', syncFestive);
    window.addEventListener('storage', syncFestive);
    document.addEventListener('visibilitychange', onVisibility);
    const unsubFirestore = subscribeFestiveAnnouncementOnline((remoteCfg) => {
      setFestiveBanner(remoteCfg);
    });
    return () => {
      cancelled = true;
      window.removeEventListener('nayopro_festive_announcement_updated', syncFestive);
      window.removeEventListener('storage', syncFestive);
      document.removeEventListener('visibilitychange', onVisibility);
      unsubFirestore();
    };
  }, []);

  const showFestiveBanner = festiveBanner.enabled && festiveBanner.text.trim().length > 0;

  const supportPhoneRaw = (siteSettings?.supportWhatsapp || BRAND_INFO.phoneRaw).replace(/[^\d+]/g, '');

  const handleInstallClick = async () => {
    const res = await install();
    if (res === 'unavailable' || isIOS) {
      setShowInstallModal(true);
    }
  };

  const go = (tab: MainTab) => {
    setDrawerOpen(false);
    onNavigate(tab);
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-sm text-slate-900 pt-safe">
        <div
          className={`max-w-7xl mx-auto px-4 lg:px-8 py-3 flex flex-wrap lg:flex-nowrap items-center justify-between ${
            showFestiveBanner ? 'gap-3' : 'gap-x-4 gap-y-2'
          }`}
        >
          {/* GAUCHE : Menu Hamburger ☰ + Logo + Slogan défilant */}
          <div className="flex items-center gap-3 order-1 shrink-0">
            {!locked && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={tr.btn_open_menu}
                className="w-11 h-11 sm:w-10 sm:h-10 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-[#111111] transition-colors shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!locked) onNavigate('home');
              }}
              className="flex items-center gap-2.5 text-left focus:outline-none min-w-0"
              aria-label={`nayo.PRO ${tx(lang, 'Accueil', 'Ebandeli', 'Home', 'Nyumbani')}`}
            >
              <div className="hidden min-[380px]:flex items-center shrink-0">
                <NayoLivingLogo size="header" variant="light" showText={false} />
              </div>
              <div className="flex flex-col leading-none min-w-0">
                <span className="font-display font-black text-base sm:text-lg tracking-tight">
                  <span className="text-[#071A3E] dark:text-white">nayo</span>.<span className="text-[#00C2A8]">PRO</span>
                </span>
                <div
                  className="max-w-[168px] sm:max-w-[230px] overflow-hidden whitespace-nowrap mt-0.5"
                  title={effectiveSlogan}
                >
                  <div className="animate-slogan-marquee inline-flex items-center text-[8px] sm:text-[9px] font-bold text-[#666666] uppercase tracking-normal sm:tracking-wider">
                    <span className="pr-4">{effectiveSlogan}</span>
                    <span className="pr-4 text-[#00C2A8]" aria-hidden="true">•</span>
                    <span className="pr-4">{effectiveSlogan}</span>
                    <span className="pr-4 text-[#00C2A8]" aria-hidden="true">•</span>
                  </div>
                </div>
              </div>
            </button>
          </div>

          {/* MILIEU : Espace Fêtes / Annonces (entre le slogan défilant et le sélecteur de langue) */}
          {showFestiveBanner && (
            <div className="order-3 lg:order-2 w-full lg:w-auto lg:flex-1 flex justify-center min-w-0">
              <FestiveBanner
                config={festiveBanner}
                className="w-full lg:w-auto lg:max-w-[440px]"
              />
            </div>
          )}

          {/* DROITE : Sélecteur Langue (Drapeau FR | EN | LN | SW | PT | ES) + Bouton S'inscrire / Profil */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 order-2 lg:order-3">
            <div
              role="group"
              aria-label={t.drawerLanguage}
              className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5 gap-0.5 max-w-[46vw] sm:max-w-none overflow-x-auto no-scrollbar"
            >
              {visibleLangs.map((opt, idx) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    id={idx === 0 ? 'btn-changer-langue' : undefined}
                    type="button"
                    onClick={() => {
                      const res = changerLangueInterieur(opt.code);
                      if (res.ok) setLang(res.lang);
                    }}
                    aria-pressed={active}
                    title={opt.label}
                    className={`px-1.5 sm:px-2 py-1 rounded-lg text-[10px] sm:text-[11px] font-extrabold inline-flex items-center gap-1 transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#071A3E] text-[#FFC107] shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <span aria-hidden="true">{opt.flag}</span>
                    <span>{opt.short}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300">
              <span>$ USD</span>
              <span>•</span>
              <span>€ EUR</span>
              <span>•</span>
              <span>{country.currency} ({country.flag})</span>
            </div>

            <button
              type="button"
              onClick={openEntryWizard}
              className="px-2.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-[11px] font-display font-black flex items-center gap-1 shadow-xs hover:opacity-90 transition-all whitespace-nowrap"
            >
              <span>🌍</span>
              <span className="hidden sm:inline">{country.flag} {tx(lang, 'Pays / Langue', 'Mboka / Lokota', 'Country / Language', 'Nchi / Lugha')}</span>
            </button>

            {!currentUser ? (
              <button
                id="btn-inscription"
                type="button"
                onClick={() => {
                  if (onOpenAuth) onOpenAuth('client');
                  else onNavigate('profile', 'profil');
                }}
                className="bg-[#1490A8] hover:opacity-90 text-white px-3 sm:px-5 py-2 sm:py-2.5 rounded-xl font-display font-bold text-[11px] sm:text-xs shadow-sm transition-all whitespace-nowrap"
              >
                {tr.btn_signup}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate('profile', 'profil')}
                className="bg-[#1490A8] text-white px-3 sm:px-4 py-2 rounded-xl font-display font-bold text-xs flex items-center gap-1.5 shadow-sm whitespace-nowrap"
              >
                <User className="w-3.5 h-3.5" />
                <span>{currentUser.name.split(' ')[0]}</span>
              </button>
            )}
          </div>
        </div>

        {/* EN BAS DU HEADER : Menu simple Expert | Marché | Emploi | Entreprises + Veille */}
        {!locked && (
          <div className="bg-white border-t border-slate-200 px-3 sm:px-4 py-1 sm:py-2 flex flex-nowrap sm:flex-wrap items-center justify-start sm:justify-center gap-3.5 sm:gap-8 overflow-x-auto sm:overflow-visible no-scrollbar touch-pan-x text-xs font-bold text-[#111111]">
            <button type="button" onClick={() => onNavigate('experts')} className="hover:text-[#1490A8] transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center shrink-0 whitespace-nowrap">{tr.nav_expert}</button>
            <button type="button" onClick={() => onNavigate('market')} className="hover:text-[#1490A8] transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center shrink-0 whitespace-nowrap">{tr.nav_market}</button>
            <button type="button" onClick={() => onNavigate('jobs')} className="hover:text-[#1490A8] transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center shrink-0 whitespace-nowrap">{tr.nav_jobs}</button>
            <button type="button" onClick={() => onNavigate('companies')} className="hover:text-[#1490A8] transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center shrink-0 whitespace-nowrap">{tr.nav_companies}</button>
            <button type="button" onClick={() => onNavigate('bibliotheque')} className="hover:text-[#1490A8] text-blue-600 transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">📚 {tx(lang, 'Bibliothèque', 'Bibliothèque', 'Library', 'Maktaba')}</button>
            <button type="button" onClick={() => onNavigate('communaute')} className="hover:text-[#1490A8] text-teal-600 transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 shrink-0 whitespace-nowrap">🤝 {tx(lang, 'Communauté', 'Communauté', 'Community', 'Jamii')}</button>
            <button type="button" onClick={() => onNavigate('espace')} className="hover:text-[#1490A8] text-[#00C2A8] transition-colors py-1 min-h-[44px] sm:min-h-0 inline-flex items-center gap-1 shrink-0 whitespace-nowrap font-black">✨ {tx(lang, 'Espace Nayo', 'Espace Nayo', 'NAYO Space', 'Eneo la Nayo')}</button>
            {cielOuvertActive && (
              <button
                type="button"
                onClick={() => onNavigate('ciel-ouvert')}
                className="inline-flex items-center gap-1.5 px-3 py-1 min-h-[44px] sm:min-h-0 shrink-0 rounded-lg bg-gradient-to-r from-amber-500 to-yellow-400 text-[#071A3E] hover:brightness-105 text-[10.5px] sm:text-[11px] font-black tracking-wide shadow-sm transition-all whitespace-nowrap"
              >
                <Radio className="w-3 h-3 text-red-600 animate-pulse" />
                <span>{tx(lang, 'CIEL OUVERT EN DIRECT', 'ZANDO YA CIEL OUVERT', 'OPEN SKY LIVE', 'SOKO WAZI LIVE')}</span>
              </button>
            )}
            {onEnterStandby && (
              <button
                type="button"
                onClick={onEnterStandby}
                className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[44px] sm:min-h-0 shrink-0 rounded-lg bg-[#071A3E] text-[#FFC107] hover:bg-[#0A2A5E] text-[10.5px] sm:text-[11px] font-black tracking-wide transition-colors whitespace-nowrap"
              >
                <Moon className="w-3 h-3" />
                <span>{tx(lang, 'METTRE EN VEILLE', 'TIA NA POMA', 'STANDBY MODE', 'HALI YA USINGIZI')}</span>
              </button>
            )}
          </div>
        )}
      </header>

        {/* Bannière Mode Hors-ligne OU Connexion faible Kinshasa 2G */}
        {!isOnline && (
          <div className="bg-amber-500 text-[#071A3E] px-4 py-1 text-xs font-bold flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            {tx(
              lang,
              'Mode hors-ligne : les fiches déjà ouvertes restent visibles.',
              'Réseau ezali te : makambo ofungolaki kala etikali komonana.',
              'Offline mode: previously opened listings remain visible.',
              'Hali ya nje ya mtandao: kurasa ulizofungua bado zinaonekana.'
            )}
          </div>
        )}
        {isOnline && weakConnection && !locked && (
          <div className="bg-[#FFC107] text-[#071A3E] px-3 sm:px-4 py-1.5 text-[11px] sm:text-xs font-extrabold flex flex-wrap items-center justify-center gap-2 text-center">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>
              {lightMode
                ? t.weakConnBanner
                : tx(
                    lang,
                    'Connexion faible détectée · Mode Haute Qualité actif',
                    'Réseau elɛmbi · Mode Haute Qualité ezali kosala',
                    'Slow connection detected · High Quality mode active'
                  )}
            </span>
            <button
              type="button"
              onClick={() => setLightMode(!lightMode)}
              className="underline font-black ml-1 cursor-pointer whitespace-nowrap"
            >
              {lightMode ? t.seeHighQualityBtn : t.lightModeLabel}
            </button>
          </div>
        )}


      {/* TIROIR GAUCHE (MENU ☰) — ORDRE EXACT DEMANDÉ */}
      {drawerOpen && !locked && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside
            className="relative w-80 max-w-[86vw] h-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden border-r border-slate-200 dark:border-slate-800 pt-safe pb-safe pl-safe"
            aria-label={tr.nav_main_menu}
          >
            {/* Entête Tiroir */}
            <div className="bg-[#071A3E] text-white px-4 py-4 flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2.5">
                <NayoLivingLogo size="sm" variant="splash" showText={false} />
                <div>
                  <div className="font-display font-black text-lg leading-none">
                    <span className="text-white">nayo</span>.<span className="text-[#00C2A8]">PRO</span>
                  </div>
                  <p className="text-[10px] font-bold text-[#00C2A8] tracking-wider uppercase mt-1">
                    {effectiveSlogan}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={tr.btn_close_menu}
                className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Liste ordonnée */}
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {/* 1. Mon Profil */}
              <button
                type="button"
                onClick={() => go('profile')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                  activeTab === 'profile'
                    ? 'bg-[#071A3E] text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-[#00C2A8]" />
                  {t.drawerProfile}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {onEnterStandby && (
                <button
                  type="button"
                  onClick={() => {
                    setDrawerOpen(false);
                    onEnterStandby();
                  }}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-black bg-[#071A3E] text-[#FFC107] hover:bg-[#0A2A5E] transition-colors"
                >
                  <span className="flex items-center gap-2.5">
                    <Moon className="w-4 h-4 text-[#00C2A8]" />
                    {tx(lang, 'METTRE EN VEILLE', 'TIA NA POMA', 'STANDBY MODE', 'HALI YA USINGIZI')}
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-75" />
                </button>
              )}

              {/* 2. Espace NAYOPRO */}
              <button
                type="button"
                onClick={() => go('espace-pro')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                  activeTab === 'espace-pro'
                    ? 'bg-[#071A3E] text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Briefcase className="w-4 h-4 text-[#FFC107]" />
                  {t.drawerEspace}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 2b. Espace Nayo (Fil public des publications) */}
              <button
                type="button"
                onClick={() => go('espace')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                  activeTab === 'espace'
                    ? 'bg-[#071A3E] text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-[#00C2A8]" />
                  <span>{tx(lang, 'Espace Nayo (Publications)', 'Espace Nayo (Masolo)', 'NAYO Space (Posts)', 'Eneo la Nayo (Machapisho)')}</span>
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 3. Se Connecter / J'ai déjà mon code */}
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  if (onOpenAuth) onOpenAuth('login');
                  else onNavigate('profile');
                }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <KeyRound className="w-4 h-4 text-[#00C2A8]" />
                  <span className="text-left leading-tight">{t.drawerLoginCode}</span>
                </span>
                <ChevronRight className="w-4 h-4 opacity-50 shrink-0" />
              </button>

              {/* 4. Départements & Services */}
              <button
                type="button"
                onClick={() => go('depts-services')}
                className={`w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold transition-colors ${
                  activeTab === 'depts-services'
                    ? 'bg-[#071A3E] text-white'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <LayoutGrid className="w-4 h-4 text-[#00C2A8]" />
                  {t.drawerDeptsServices}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 5. Langues actives FR / LN / EN */}
              <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
                <div className="flex items-center gap-2 text-xs font-extrabold text-slate-700 dark:text-slate-200 uppercase">
                  <Globe className="w-4 h-4 text-[#00C2A8]" />
                  <span>{t.drawerLanguage}</span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {visibleLangs.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => {
                        const res = changerLangueInterieur(opt.code);
                        if (res.ok) setLang(res.lang);
                      }}
                      className={`py-1.5 px-2 rounded-lg text-[11px] font-black inline-flex items-center justify-center gap-1 transition-colors ${
                        lang === opt.code
                          ? 'bg-[#071A3E] text-[#FFC107]'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      <span aria-hidden="true">{opt.flag}</span>
                      <span>{opt.short}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 6. Mode Léger ON/OFF */}
              <button
                type="button"
                onClick={() => setLightMode(!lightMode)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Zap className="w-4 h-4 text-[#FFC107]" />
                  {t.drawerLightMode}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                    lightMode
                      ? 'bg-[#FFC107] text-[#071A3E]'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {lightMode ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* 7. Mode Sombre ON/OFF */}
              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  {darkMode ? <Moon className="w-4 h-4 text-[#00C2A8]" /> : <Sun className="w-4 h-4 text-amber-500" />}
                  {t.drawerDarkMode}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                    darkMode
                      ? 'bg-[#00C2A8] text-[#071A3E]'
                      : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {darkMode ? 'ON' : 'OFF'}
                </span>
              </button>

              {/* Devise compacte */}
              <div className="px-3.5 py-2 flex items-center justify-between">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                  {tx(lang, 'Devise', 'Mbongo', 'Currency', 'Sarafu')}
                </span>
                <CurrencySelector compact />
              </div>

              <div className="border-t border-slate-200 dark:border-slate-800 my-1.5" />

              {/* 8. Paramètres */}
              <button
                type="button"
                onClick={() => go('settings')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <span className="flex items-center gap-2.5">
                  <Settings className="w-4 h-4 text-slate-500 dark:text-slate-400" />
                  {t.drawerSettings}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 9. Aide */}
              <button
                type="button"
                onClick={() => go('help')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <span className="flex items-center gap-2.5">
                  <HelpCircle className="w-4 h-4 text-[#00C2A8]" />
                  {t.drawerHelp}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 10. Conditions */}
              <button
                type="button"
                onClick={() => go('conditions')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <span className="flex items-center gap-2.5">
                  <FileText className="w-4 h-4 text-[#00C2A8]" />
                  {t.drawerConditions}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 11. Contact */}
              <button
                type="button"
                onClick={() => go('contact')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <span className="flex items-center gap-2.5">
                  <Mail className="w-4 h-4 text-[#00C2A8]" />
                  {t.drawerContact}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 12. À propos de NAYOPRO */}
              <button
                type="button"
                onClick={() => go('about')}
                className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-bold hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100"
              >
                <span className="flex items-center gap-2.5">
                  <Info className="w-4 h-4 text-[#FFC107]" />
                  {t.drawerAbout}
                </span>
                <ChevronRight className="w-4 h-4 opacity-50" />
              </button>

              {/* 13. Appeler NAYOPRO */}
              <a
                href={`tel:${supportPhoneRaw}`}
                onClick={() => {
                  setDrawerOpen(false);
                  api
                    .logCall({ targetName: 'Direction NAYOPRO', service: 'Tiroir Menu', sourceBlock: 'drawer' })
                    .catch(() => {});
                }}
                className="w-full flex items-center justify-between px-3.5 py-3 rounded-xl text-sm font-black bg-[#00C2A8] text-[#071A3E] hover:bg-emerald-400 transition-colors"
              >
                <span className="flex items-center gap-2.5">
                  <Phone className="w-4 h-4" />
                  {t.drawerCallNayo}
                </span>
                <span className="text-xs font-mono-num">{BRAND_INFO.phoneDisplay}</span>
              </a>
            </div>

            {/* 14. Bouton visible Installer l'application (PWA) */}
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  void handleInstallClick();
                }}
                className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-sm font-black shadow-sm transition-colors"
              >
                <Download className="w-4 h-4 text-[#FFC107]" />
                <span>
                  {isInstalled
                    ? tx(lang, 'Application installée ✓', 'Application etiami ✓', 'App installed ✓', 'Programu imesakinishwa ✓')
                    : t.installAppBtn}
                </span>
              </button>
              <p className="text-[10px] text-center text-slate-500 dark:text-slate-400 mt-1">
                {t.installAppSubtitle}
              </p>
            </div>
          </aside>
        </div>
      )}

      {showCityModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-700 shadow-xl space-y-3 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#071A3E] dark:text-white">
                {tx(
                  lang,
                  'Zone détectée : Kinshasa - RDC',
                  'Esika emonani : Kinshasa - RDC',
                  'Detected zone: Kinshasa - DRC',
                  'Eneo lililotambuliwa: Kinshasa - DRC'
                )}
              </h3>
              <button
                type="button"
                onClick={() => setShowCityModal(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              {tx(
                lang,
                'Pays = RDC · Ville = Kinshasa · Vous pouvez préciser votre commune :',
                'Ekolo = RDC · Engumba = Kinshasa · Pona commune na yo :',
                'Country = DRC · City = Kinshasa · Choose your commune below:',
                'Nchi = DRC · Jiji = Kinshasa · Chagua komini yako hapa chini:'
              )}
            </p>
            <div className="grid grid-cols-2 gap-2">
              {KINSHASA_ZONES_QUICK.map((city) => (
                <button
                  key={city}
                  type="button"
                  onClick={() => {
                    onChangeCityLabel?.(city);
                    setShowCityModal(false);
                  }}
                  className={`px-3 py-2 rounded-xl text-xs font-bold text-left border transition-colors ${
                    detectedCityLabel === city
                      ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {city}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {showInstallModal && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-700 shadow-xl my-auto">
            <h3 className="font-display font-bold text-lg text-[#071A3E] dark:text-white">
              {t.installAppBtn} (NAYOPRO)
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isIOS
                ? tx(
                    lang,
                    '1. Touchez Partager en bas de Safari. 2. Choisissez « Sur l’écran d’accueil » pour ouvrir NAYOPRO en 1 clic.',
                    '1. Finika Partager na Safari. 2. Pona « Sur l’écran d’accueil » mpo na kofungola NAYOPRO mbala moko.',
                    '1. Tap Share at the bottom of Safari. 2. Choose "Add to Home Screen" to open NAYOPRO in 1 tap.',
                    '1. Gusa Shiriki chini ya Safari. 2. Chagua "Ongeza kwenye Skrini ya Kwanza" kufungua NAYOPRO kwa mguso 1.'
                  )
                : tx(
                    lang,
                    'Dans le menu de votre navigateur (⋮ en haut à droite), sélectionnez « Installer l’application » ou « Ajouter à l’écran d’accueil ».',
                    'Na menu ya navigateur na yo (⋮ na likolo), pona « Installer l’application » to « Tia na écran ya accueil ».',
                    'In your browser menu (⋮ top right), select "Install app" or "Add to Home screen".',
                    'Kwenye menyu ya kivinjari chako (⋮ juu kulia), chagua "Sakinisha programu" au "Ongeza kwenye skrini".'
                  )}
            </p>
            <button
              type="button"
              onClick={() => setShowInstallModal(false)}
              className="mt-5 w-full py-2.5 rounded-xl bg-[#071A3E] text-white text-sm font-bold"
            >
              {tx(lang, 'Compris', 'Nandimi', 'Got it', 'Nimeelewa')}
            </button>
          </div>
        </div>
      )}
    </>
  );
};

// Navigation fixe en bas : 5 onglets exacts (Accueil / Expert / Marché / Profil / Ciel Ouvert)
export const BottomNav: React.FC<{ activeTab: MainTab; onNavigate: (tab: MainTab, focusId?: string) => void }> = ({
  activeTab,
  onNavigate,
}) => {
  const { lang, t, tr } = useLanguage();
  const [cielOuvertActive, setCielOuvertActive] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubRealtime = subscribeCielOuvertOnline(({ schedule, marketWindow }) => {
      if (!active) return;
      setCielOuvertActive(isCielOuvertClientOpen(schedule, marketWindow));
    });
    api
      .getCielOuvertState()
      .then((res) => {
        if (!active || !res?.schedule) return;
        setCielOuvertActive(
          !res.closed && isCielOuvertClientOpen(res.schedule, res.marketWindow)
        );
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubRealtime();
    };
  }, []);

  const items: { id: MainTab; focusId: string; label: string; icon: React.ReactNode; isCielOuvert?: boolean }[] = [
    { id: 'home', focusId: 'accueil', label: t.navHome, icon: <Home className="w-5 h-5" /> },
    { id: 'experts', focusId: 'experts', label: t.navExperts, icon: <Wrench className="w-5 h-5" /> },
    { id: 'market', focusId: 'marche', label: t.navMarket, icon: <ShoppingBag className="w-5 h-5" /> },
    { id: 'profile', focusId: 'profil', label: t.navProfile, icon: <User className="w-5 h-5" /> },
    ...(cielOuvertActive
      ? [
          {
            id: 'ciel-ouvert' as MainTab,
            focusId: 'ciel-ouvert',
            label: tx(lang, 'EN DIRECT', 'NA LIVE', 'LIVE', 'MOJA KWA MOJA'),
            icon: <Radio className="w-5 h-5 text-[#FFC107] animate-pulse" />,
            isCielOuvert: true,
          },
        ]
      : []),
  ];

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      aria-label={tr.nav_mobile_bar}
    >
      <div className={`grid ${cielOuvertActive ? 'grid-cols-5' : 'grid-cols-4'} h-16 items-center`}>
        {items.map((item) => {
          const isActive =
            activeTab === item.id ||
            (item.id === 'experts' && (activeTab === 'depts-services' || activeTab === 'companies')) ||
            (item.id === 'profile' &&
              (activeTab === 'espace-pro' ||
                activeTab === 'subscription' ||
                activeTab === 'contact' ||
                activeTab === 'orders' ||
                activeTab === 'conditions' ||
                activeTab === 'settings' ||
                activeTab === 'help' ||
                activeTab === 'about' ||
                activeTab === 'privacy')) ||
            (item.id === 'home' && (activeTab === 'jobs' || activeTab === 'espace'));

          const isGoldLive = item.isCielOuvert && cielOuvertActive;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id, item.focusId)}
              className={`flex flex-col items-center justify-center min-h-[44px] px-0.5 transition-colors ${
                isGoldLive
                  ? 'text-amber-500 dark:text-[#FFC107]'
                  : isActive
                    ? 'text-[#071A3E] dark:text-[#FFC107]'
                    : 'text-slate-500 dark:text-slate-400 hover:text-[#071A3E] dark:hover:text-white'
              }`}
            >
              <span
                className={`p-1 rounded-lg transition-colors ${
                  isGoldLive
                    ? 'bg-amber-400/20 text-[#FFC107] ring-1 ring-amber-400/50'
                    : isActive
                      ? 'bg-[#00C2A8]/20 text-[#071A3E] dark:text-[#00C2A8]'
                      : ''
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`text-[9px] min-[360px]:text-[9.5px] mt-0.5 whitespace-nowrap ${
                  isGoldLive
                    ? 'font-black text-amber-500 dark:text-[#FFC107]'
                    : isActive
                      ? 'font-black text-[#071A3E] dark:text-[#FFC107]'
                      : 'font-semibold'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

export type AdminBottomTarget = 'admin' | 'home' | 'experts' | 'market' | 'profile' | 'ciel-ouvert' | 'wallet';

// Barre fixe en bas dans l'Admin (même ergonomie que le site + accès direct Admin & Wallet)
export const AdminBottomBar: React.FC<{
  activeTarget: AdminBottomTarget;
  onSelect: (target: AdminBottomTarget) => void;
}> = ({ activeTarget, onSelect }) => {
  const [cielOuvertActive, setCielOuvertActive] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubRealtime = subscribeCielOuvertOnline(({ schedule }) => {
      if (!active) return;
      setCielOuvertActive(Boolean(schedule?.enabled) && schedule.mode !== 'FERME');
    });
    api
      .getCielOuvertState()
      .then((res) => {
        if (!active || !res?.schedule) return;
        setCielOuvertActive(Boolean(res.schedule.enabled) && res.schedule.mode !== 'FERME');
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubRealtime();
    };
  }, []);

  const { lang } = useLanguage();
  const items: Array<{
    id: AdminBottomTarget;
    label: string;
    icon: React.ReactNode;
    isGoldLive?: boolean;
  }> = [
    { id: 'admin', label: 'Admin', icon: <ShieldCheck className="w-4 h-4 sm:w-5 sm:h-5" /> },
    { id: 'home', label: tx(lang, 'Accueil', 'Ebandeli', 'Home', 'Nyumbani'), icon: <Home className="w-4 h-4 sm:w-5 sm:h-5" /> },
    { id: 'experts', label: tx(lang, 'Expert', 'Expert', 'Expert', 'Mtaalamu'), icon: <Wrench className="w-4 h-4 sm:w-5 sm:h-5" /> },
    { id: 'market', label: tx(lang, 'Marché', 'Zando', 'Market', 'Soko'), icon: <ShoppingBag className="w-4 h-4 sm:w-5 sm:h-5" /> },
    { id: 'profile', label: tx(lang, 'Profil', 'Profil', 'Profile', 'Wasifu'), icon: <User className="w-4 h-4 sm:w-5 sm:h-5" /> },
    {
      id: 'ciel-ouvert',
      label: cielOuvertActive
        ? tx(lang, 'Ciel LIVE', 'Ciel LIVE', 'Sky LIVE', 'Anga LIVE')
        : tx(lang, 'Ciel Ouvert', 'Ciel Ouvert', 'Open Sky', 'Anga Wazi'),
      icon: <Radio className={`w-4 h-4 sm:w-5 sm:h-5 ${cielOuvertActive ? 'text-[#FFC107] animate-pulse' : ''}`} />,
      isGoldLive: cielOuvertActive,
    },
    { id: 'wallet', label: 'Wallet', icon: <Wallet className="w-4 h-4 sm:w-5 sm:h-5" /> },
  ];

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 bg-[#071A3E]/95 backdrop-blur-md border-t-2 border-[#FFC107] shadow-2xl pb-safe"
      aria-label={tx(lang, 'Barre de navigation Plein Pouvoir Admin', 'Barre ya navigation Admin', 'Admin navigation bar', 'Upau wa urambazaji wa Msimamizi')}
    >
      <div className="max-w-7xl mx-auto grid grid-cols-7 h-16 items-center px-1 sm:px-4 gap-0.5">
        {items.map((item) => {
          const isActive = activeTarget === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelect(item.id)}
              className={`flex flex-col items-center justify-center min-h-[46px] px-0.5 rounded-xl transition-colors ${
                isActive
                  ? 'bg-[#FFC107] text-[#071A3E]'
                  : item.isGoldLive
                    ? 'text-[#FFC107] hover:bg-white/10'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <span className="leading-none">{item.icon}</span>
              <span className="text-[9px] sm:text-[11px] font-black mt-0.5 truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};

const SOCIAL_LINKS: Array<{
  name: string;
  href: string;
  svgPath: string;
}> = [
  {
    name: 'Facebook',
    href: 'https://www.facebook.com/profile.php?id=61584071150111',
    svgPath:
      'M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z',
  },
  {
    name: 'Instagram',
    href: 'https://www.instagram.com/nayopro1',
    svgPath:
      'M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z',
  },
  {
    name: 'TikTok',
    href: 'https://www.tiktok.com/@nayopro4',
    svgPath:
      'M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64 2.93 2.93 0 0 1 .88.13V9.4a6.84 6.84 0 0 0-1-.05A6.33 6.33 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1-.1z',
  },
  {
    name: 'X',
    href: 'https://x.com/nayo_pro',
    svgPath:
      'M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z',
  },
];

export const Footer: React.FC<{
  onNavigate: (tab: MainTab, focusId?: string) => void;
  siteSettings?: SiteSettings;
  siteVersion?: string;
  locked?: boolean;
}> = ({ onNavigate, locked = false }) => {
  const { lang, tr } = useLanguage();
  const [effectiveSlogan, setEffectiveSlogan] = useState<string>(() => resolveEffectiveSlogan(lang));

  useEffect(() => {
    setEffectiveSlogan(resolveEffectiveSlogan(lang));
    const handleSloganUpdated = () => {
      setEffectiveSlogan(resolveEffectiveSlogan(lang));
    };
    window.addEventListener('nayopro_slogan_updated', handleSloganUpdated);
    window.addEventListener('storage', handleSloganUpdated);
    return () => {
      window.removeEventListener('nayopro_slogan_updated', handleSloganUpdated);
      window.removeEventListener('storage', handleSloganUpdated);
    };
  }, [lang]);

  return (
    <footer
      style={{ backgroundColor: '#000000' }}
      className={`text-white mt-10 ${locked ? 'pb-8' : 'pb-28 lg:pb-10'} pb-safe border-t border-slate-800`}
    >
      <div className="max-w-7xl mx-auto px-4 lg:px-8 pt-8 pb-6 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-col items-center md:items-start text-center md:text-left">
          <div className="flex items-center gap-3">
            <NayoLivingLogo size="sm" variant="splash" showText={false} />
            <span className="font-display font-black text-xl tracking-tight text-white">
              <span className="text-white">nayo</span>.<span className="text-[#00C2A8]">PRO</span>
            </span>
            <img
              src="/assets/aistudio/t_l_chargement_65007543.png"
              alt="QR Code NAYOPRO"
              className="w-10 h-10 object-contain rounded-lg bg-white p-1"
            />
          </div>
          <p className="text-xs text-[#666666] font-extrabold mt-1 uppercase tracking-wider">{effectiveSlogan}</p>
          <p className="text-xs text-slate-400 mt-2">
            © 2026 NAYOPRO - Kinshasa - www.nayopro.pro
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-bold text-slate-300">
          <button type="button" onClick={() => onNavigate('experts')} className="hover:text-white transition-colors">
            {tr.nav_expert}
          </button>
          <button type="button" onClick={() => onNavigate('market')} className="hover:text-white transition-colors">
            {tr.nav_market}
          </button>
          <button type="button" onClick={() => onNavigate('jobs')} className="hover:text-white transition-colors">
            {tr.nav_jobs}
          </button>
          <button type="button" onClick={() => onNavigate('companies')} className="hover:text-white transition-colors">
            {tr.nav_companies}
          </button>
          <button type="button" onClick={() => onNavigate('contact')} className="hover:text-white transition-colors">
            Contact
          </button>
        </div>
      </div>

      <div className="border-t border-white/10 py-6 px-4 flex items-center justify-center gap-6 sm:gap-8">
        {SOCIAL_LINKS.map((item) => (
          <a
            key={item.name}
            href={item.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={item.name}
            title={item.name}
            className="w-11 h-11 rounded-full inline-flex items-center justify-center text-white hover:text-[#FFC107] hover:bg-white/10 hover:scale-110 transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#FFC107]"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
              className="w-6 h-6"
            >
              <path d={item.svgPath} />
            </svg>
          </a>
        ))}
      </div>
    </footer>
  );
};
