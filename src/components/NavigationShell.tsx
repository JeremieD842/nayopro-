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
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sun,
  User,
  WifiOff,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { CurrencySelector } from '../lib/currency.tsx';
import { SITE_LANGUAGES, useLanguage, tx } from '../lib/i18n.tsx';
import { usePWAInstall } from '../lib/usePWAInstall.ts';
import type { PartnerItem, SiteSettings, UserAccount } from '../types.ts';

export type MainTab =
  | 'home'
  | 'market'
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
  | 'conditions';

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
  const { lang, setLang, t, tr, enabledLanguages, lightMode, setLightMode, darkMode, setDarkMode, weakConnection } = useLanguage();
  const visibleLangs = SITE_LANGUAGES.filter((opt) => enabledLanguages.includes(opt.code));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const [showCityModal, setShowCityModal] = useState(false);
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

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
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-sm text-slate-900">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
          {/* GAUCHE : Menu Hamburger ☰ + Logo */}
          <div className="flex items-center gap-3">
            {!locked && (
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label={tr.btn_open_menu}
                className="w-10 h-10 rounded-xl bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-[#111111] transition-colors shrink-0"
              >
                <Menu className="w-5 h-5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!locked) onNavigate('home');
              }}
              className="flex items-center gap-2 text-left focus:outline-none min-w-0"
            >
              <div className="hidden min-[380px]:flex items-center gap-1.5 shrink-0">
                <div className="w-8 h-8 rounded-xl bg-[#1490A8] flex items-center justify-center text-white shadow-sm">
                  <Wrench className="w-4 h-4" />
                </div>
                <div className="w-8 h-8 rounded-xl bg-[#111111] flex items-center justify-center text-white shadow-sm">
                  <Building2 className="w-4 h-4" />
                </div>
              </div>
              <div className="flex flex-col leading-none">
                <span className="font-display font-black text-base sm:text-lg tracking-tight">
                  <span style={{ color: '#1490A8' }}>nayo</span>.<span style={{ color: '#111111' }}>PRO</span>
                </span>
                <span className="text-[8.5px] sm:text-[9px] font-bold text-[#666666] uppercase tracking-wider mt-0.5 truncate max-w-[140px] sm:max-w-none">
                  {tr.header_tagline}
                </span>
              </div>
            </button>
          </div>

          {/* DROITE : Sélecteur Langue (Drapeau FR | LN | EN) + Bouton S'inscrire / Profil */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div
              role="group"
              aria-label={t.drawerLanguage}
              className="inline-flex items-center bg-slate-100 border border-slate-200 rounded-xl p-0.5 gap-0.5"
            >
              {visibleLangs.map((opt) => {
                const active = lang === opt.code;
                return (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLang(opt.code)}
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

            {!currentUser ? (
              <button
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
          <div className="bg-white border-t border-slate-200 px-3 sm:px-4 py-2 flex flex-wrap items-center justify-center gap-3.5 sm:gap-8 text-xs font-bold text-[#111111]">
            <button type="button" onClick={() => onNavigate('experts')} className="hover:text-[#1490A8] transition-colors py-1 whitespace-nowrap">{tr.nav_expert}</button>
            <button type="button" onClick={() => onNavigate('market')} className="hover:text-[#1490A8] transition-colors py-1 whitespace-nowrap">{tr.nav_market}</button>
            <button type="button" onClick={() => onNavigate('jobs')} className="hover:text-[#1490A8] transition-colors py-1 whitespace-nowrap">{tr.nav_jobs}</button>
            <button type="button" onClick={() => onNavigate('companies')} className="hover:text-[#1490A8] transition-colors py-1 whitespace-nowrap">{tr.nav_companies}</button>
            {onEnterStandby && (
              <button
                type="button"
                onClick={onEnterStandby}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#FFC107] hover:bg-[#0A2A5E] text-[10.5px] sm:text-[11px] font-black tracking-wide transition-colors whitespace-nowrap"
              >
                <Moon className="w-3 h-3" />
                <span>METTRE EN VEILLE</span>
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
          <div className="bg-[#FFC107] text-[#071A3E] px-4 py-1 text-xs font-extrabold flex flex-wrap items-center justify-center gap-2">
            <Zap className="w-3.5 h-3.5 shrink-0" />
            <span>{t.weakConnBanner}</span>
            <button
              type="button"
              onClick={() => setLightMode(!lightMode)}
              className="underline font-extrabold ml-1"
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
            className="relative w-80 max-w-[86vw] h-full bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl flex flex-col overflow-hidden border-r border-slate-200 dark:border-slate-800"
            aria-label={tr.nav_main_menu}
          >
            {/* Entête Tiroir */}
            <div className="bg-[#071A3E] text-white px-4 py-4 flex items-center justify-between gap-2 shrink-0">
              <div>
                <div className="font-display font-black text-lg leading-none">
                  nayo.<span className="text-[#FFC107]">PRO</span>
                </div>
                <p className="text-[10px] font-bold text-[#00C2A8] tracking-wider uppercase mt-1">
                  {t.slogan}
                </p>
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
                    METTRE EN VEILLE
                  </span>
                  <ChevronRight className="w-4 h-4 opacity-75" />
                </button>
              )}

              {/* 2. Espace NAYOpro */}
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
                <div className="grid grid-cols-3 gap-1.5">
                  {visibleLangs.map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      onClick={() => setLang(opt.code)}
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

              {/* 12. À propos de NAYOpro */}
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

              {/* 13. Appeler NAYOpro */}
              <a
                href={`tel:${supportPhoneRaw}`}
                onClick={() => {
                  setDrawerOpen(false);
                  api
                    .logCall({ targetName: 'Direction NAYOpro', service: 'Tiroir Menu', sourceBlock: 'drawer' })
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
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-5 border border-slate-200 dark:border-slate-700 shadow-xl space-y-3">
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
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-sm w-full p-6 border border-slate-200 dark:border-slate-700 shadow-xl">
            <h3 className="font-display font-bold text-lg text-[#071A3E] dark:text-white">
              {t.installAppBtn} (nayo.PRO)
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {isIOS
                ? tx(
                    lang,
                    '1. Touchez Partager en bas de Safari. 2. Choisissez « Sur l’écran d’accueil » pour ouvrir nayo.PRO en 1 clic.',
                    '1. Finika Partager na Safari. 2. Pona « Sur l’écran d’accueil » mpo na kofungola nayo.PRO mbala moko.',
                    '1. Tap Share at the bottom of Safari. 2. Choose "Add to Home Screen" to open nayo.PRO in 1 tap.',
                    '1. Gusa Shiriki chini ya Safari. 2. Chagua "Ongeza kwenye Skrini ya Kwanza" kufungua nayo.PRO kwa mguso 1.'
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

// Navigation fixe en bas : 4 onglets exacts (Accueil / Experts / Marché / Mon Profil)
export const BottomNav: React.FC<{ activeTab: MainTab; onNavigate: (tab: MainTab, focusId?: string) => void }> = ({
  activeTab,
  onNavigate,
}) => {
  const { t, tr } = useLanguage();
  const items: { id: MainTab; focusId: string; label: string; icon: React.ReactNode }[] = [
    { id: 'home', focusId: 'accueil', label: t.navHome, icon: <Home className="w-5 h-5" /> },
    { id: 'experts', focusId: 'experts', label: t.navExperts, icon: <Wrench className="w-5 h-5" /> },
    { id: 'market', focusId: 'marche', label: t.navMarket, icon: <ShoppingBag className="w-5 h-5" /> },
    { id: 'profile', focusId: 'profil', label: t.navProfile, icon: <User className="w-5 h-5" /> },
  ];

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 pb-safe"
      aria-label={tr.nav_mobile_bar}
    >
      <div className="grid grid-cols-4 h-16 items-center">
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
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id, item.focusId)}
              className={`flex flex-col items-center justify-center min-h-[44px] px-0.5 transition-colors ${
                isActive
                  ? 'text-[#071A3E] dark:text-[#FFC107]'
                  : 'text-slate-500 dark:text-slate-400 hover:text-[#071A3E] dark:hover:text-white'
              }`}
            >
              <span
                className={`p-1 rounded-lg transition-colors ${
                  isActive ? 'bg-[#00C2A8]/20 text-[#071A3E] dark:text-[#00C2A8]' : ''
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`text-[9.5px] min-[360px]:text-[10px] mt-0.5 whitespace-nowrap ${
                  isActive ? 'font-black text-[#071A3E] dark:text-[#FFC107]' : 'font-semibold'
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

export const Footer: React.FC<{
  onNavigate: (tab: MainTab, focusId?: string) => void;
  siteSettings?: SiteSettings;
  siteVersion?: string;
  locked?: boolean;
}> = ({ onNavigate, siteSettings, siteVersion = 'v3 - 30s veille', locked = false }) => {
  const { t, tr } = useLanguage();
  return (
    <footer
      style={{ backgroundColor: '#111111' }}
      className={`text-white mt-10 ${locked ? 'pb-8' : 'pb-32 lg:pb-14'} border-t border-slate-800`}
    >
      <div className="max-w-7xl mx-auto px-4 lg:px-8 py-10 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="flex flex-col items-center md:items-start text-center md:text-left">
          <div className="flex items-center gap-2">
            <span className="font-display font-black text-xl tracking-tight text-white">
              <span style={{ color: '#1490A8' }}>nayo</span>.<span className="text-white">PRO</span>
            </span>
          </div>
          <p className="text-xs text-[#666666] font-extrabold mt-1 uppercase tracking-wider">{t.slogan}</p>
          <p className="text-xs text-slate-400 mt-2">
            {tr.footer_copyright}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="https://play.google.com/store"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-colors"
          >
            Google Play
          </a>
          <a
            href="https://www.apple.com/app-store/"
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-xs font-bold text-white transition-colors"
          >
            App Store
          </a>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 lg:px-8 pb-8 flex flex-col items-center text-center border-t border-slate-800/80 pt-6">
        <p className="text-sm font-bold text-white mb-3">{tr.footer_scan_qr}</p>
        <a
          href="https://nayopro-l-expertise-sans-fronti-res.ai.studio/NAYOpro"
          target="_blank"
          rel="noopener noreferrer"
          className="text-xs font-bold text-[#1490A8] hover:underline"
        >
          https://nayopro-l-expertise-sans-fronti-res.ai.studio/NAYOpro
        </a>
        <p className="text-[10px] text-slate-500 mt-4 tracking-wide">
          Version {siteVersion || siteSettings?.version_site || 'v3 - 30s veille'}
        </p>
      </div>
    </footer>
  );
};
