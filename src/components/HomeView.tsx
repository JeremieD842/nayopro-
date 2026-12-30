import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  Radio,
  Search,
  ShieldAlert,
  ShoppingBag,
  Smartphone,
  Star,
  Store,
  Volume2,
} from 'lucide-react';
import {
  BRAND_INFO,
  INDUSTRIAL_CATALOG_AJ,
  isExpertVerifiedStrict,
} from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink, getContactGoUrl } from '../lib/api.ts';
import { resolveEffectiveSlogan } from '../lib/adminLiveBridge.ts';
import {
  isCielOuvertClientOpen,
  subscribeCielOuvertOnline,
} from '../lib/cielOuvertSync.ts';
import { hasCardPhone } from '../lib/cardFormat.ts';
import { DEFAULT_MAX_PRICE_FILTER, MultiPrice, formatSpaced, useCurrency } from '../lib/currency.tsx';
import { LANGUAGE_LABELS, tx, useLanguage } from '../lib/i18n.tsx';
import { getLocalizedDeptName, getLocalizedService } from '../lib/translations/departments.ts';
import { usePWAInstall } from '../lib/usePWAInstall.ts';
import { parseVoiceQuery, speakNayo } from '../lib/v5Assets.ts';
import { MAX_SEARCH_LENGTH, sanitizeUserInput } from '../lib/security.ts';
import type {
  BillboardAd,
  CmsPublicContent,
  DepartmentItem,
  ExpertProfile,
  MaterialItem,
  PartnerItem,
  SiteSettings,
  UserAccount,
  VisitorGeoZone,
} from '../types.ts';
import { BillboardPanel } from './BillboardPanel.tsx';
import { MaterialVisual } from './BrandVisuals.tsx';
import { CmsPublicShowcaseSection } from './CmsPublicShowcaseSection.tsx';
import { PartnersBanner } from './PartnersBanner.tsx';
import { SubscriptionStatusWidget } from './SubscriptionStatusWidget.tsx';
import type { SubscriptionPlanId } from '../lib/subscriptionSystem.ts';
import type { R32PanneauEtatConfig, R32PartenairesConfig } from '../../shared/r32Settings.ts';

interface HomeViewProps {
  currentUser: UserAccount | null;
  departments: DepartmentItem[];
  experts: ExpertProfile[];
  materials: MaterialItem[];
  partners: PartnerItem[];
  billboardAds?: BillboardAd[];
  hasMoreAds?: boolean;
  onLoadMoreAds?: () => void;
  cmsPublicContents?: CmsPublicContent[];
  visitorZone?: VisitorGeoZone;
  onAdViewed?: (adId: string, vuesTotales: number) => void;
  isAdmin?: boolean;
  onDeleteAd?: (ad: BillboardAd) => void | Promise<void>;
  siteSettings?: SiteSettings;
  panneauEtat?: R32PanneauEtatConfig | null;
  partenairesConfig?: R32PartenairesConfig | null;
  maxPriceFilter?: number;
  referenceProvince: string;
  referenceCommune: string;
  onSearchSubmit: (
    query: string,
    target: 'market' | 'experts' | 'jobs',
    departmentId?: string,
    province?: string,
    commune?: string
  ) => void;
  onNavigateBlock: (block: 'market' | 'experts' | 'depts-services' | 'companies' | 'jobs' | 'espace' | 'profile' | 'ciel-ouvert', focusId?: string) => void;
  onOpenDeptsServices: (modeLabel?: string) => void;
  onOpenProblemPhoto: () => void;
  onSelectExpert: (expert: ExpertProfile) => void;
  onReserveMarketItem: (material: MaterialItem) => void;
  onOpenAuthMode?: (mode: 'client' | 'login' | 'devenir' | 'entreprise', focusId?: string) => void;
  onOpenSubscription?: (planId?: SubscriptionPlanId) => void;
}

interface AutocompleteSuggestion {
  kind: 'service' | 'dept' | 'expert' | 'material';
  label: string;
  sublabel: string;
  query: string;
  target: 'experts' | 'market';
  departmentId?: string;
  expert?: ExpertProfile;
}

const APP_SHARE_URL = 'https://www.nayopro.pro';

export const HomeView: React.FC<HomeViewProps> = ({
  currentUser,
  departments,
  experts,
  materials,
  partners,
  billboardAds = [],
  hasMoreAds = false,
  onLoadMoreAds,
  cmsPublicContents = [],
  visitorZone,
  onAdViewed,
  isAdmin = false,
  onDeleteAd,
  siteSettings,
  panneauEtat,
  partenairesConfig,
  maxPriceFilter = DEFAULT_MAX_PRICE_FILTER,
  referenceProvince,
  referenceCommune,
  onSearchSubmit,
  onNavigateBlock,
  onOpenDeptsServices,
  onOpenProblemPhoto,
  onSelectExpert,
  onReserveMarketItem,
  onOpenAuthMode,
  onOpenSubscription,
}) => {
  const { lang, t, tr, lightMode } = useLanguage();
  const { formatPrimary, formatTriple } = useCurrency();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const [query, setQuery] = useState('');
  const [showDropdown, setShowDropdown] = useState(false);
  const [listeningVoice, setListeningVoice] = useState(false);
  const [assistStatus, setAssistStatus] = useState<string | null>(null);
  const [showPwaInfo, setShowPwaInfo] = useState(false);
  const [expertFilter, setExpertFilter] = useState<'all' | 'dispo' | 'proche' | 'pascher'>('all');
  const [cielOuvertActive, setCielOuvertActive] = useState(false);
  const [cielOuvertLiveCount, setCielOuvertLiveCount] = useState(0);
  const [cielOuvertHoursLabel, setCielOuvertHoursLabel] = useState<string>('08:00 - 22:00 (Kinshasa)');
  const [cielOuvertBannerText, setCielOuvertBannerText] = useState<string>('MARCHÉ CIEL OUVERT - EN DIRECT');
  const [cielOuvertCommission, setCielOuvertCommission] = useState<number>(0);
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

  useEffect(() => {
    let active = true;
    const applySchedule = (
      schedule: import('../types.ts').CielOuvertScheduleConfig,
      marketWindow?: import('../types.ts').CielOuvertMarketWindow,
      closed?: boolean,
      liveSessions?: unknown[]
    ) => {
      if (!active) return;
      const isClientOpen = !closed && isCielOuvertClientOpen(schedule, marketWindow);
      setCielOuvertActive(isClientOpen);
      if (Array.isArray(liveSessions)) {
        setCielOuvertLiveCount(liveSessions.length);
      }
      setCielOuvertHoursLabel(
        schedule.mode === 'OUVERT'
          ? 'Ouvert en continu (Kinshasa)'
          : `${schedule.dailyStartTime} - ${schedule.dailyEndTime} (Kinshasa)`
      );
      setCielOuvertBannerText(schedule.bannerText || 'MARCHÉ CIEL OUVERT - EN DIRECT');
      setCielOuvertCommission(Number(schedule.commissionPercent ?? 0));
    };

    const unsubRealtime = subscribeCielOuvertOnline(({ schedule, marketWindow }) => {
      applySchedule(schedule, marketWindow);
    });

    api
      .getCielOuvertState()
      .then((res) => {
        if (res?.schedule) {
          applySchedule(res.schedule, res.marketWindow, res.closed, res.liveSessions);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      unsubRealtime();
    };
  }, []);

  const supportPhoneRaw = (siteSettings?.supportWhatsapp || BRAND_INFO.phoneRaw).replace(/[^\d+]/g, '');

  const liveSuggestions = useMemo<AutocompleteSuggestion[]>(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: AutocompleteSuggestion[] = [];

    for (const d of departments) {
      const locDeptName = getLocalizedDeptName(d, lang).replace(/^\d+\.\s*/, '');
      if (d.name.toLowerCase().includes(q) || locDeptName.toLowerCase().includes(q)) {
        results.push({
          kind: 'dept',
          label: locDeptName,
          sublabel: `${t.deptsAndServicesTitle} (${d.services.length})`,
          query: '',
          target: 'experts',
          departmentId: d.id,
        });
      }
      for (const s of d.services) {
        const locSrv = getLocalizedService(s, lang);
        if ((s.toLowerCase().includes(q) || locSrv.toLowerCase().includes(q)) && results.length < 12) {
          results.push({
            kind: 'service',
            label: locSrv,
            sublabel: locDeptName,
            query: s,
            target: d.id === 'dept-02' ? 'market' : 'experts',
            departmentId: d.id,
          });
        }
      }
    }

    for (const sub of INDUSTRIAL_CATALOG_AJ) {
      for (const item of sub.services) {
        if (item.toLowerCase().includes(q) && results.length < 15) {
          results.push({
            kind: 'service',
            label: item,
            sublabel: sub.title,
            query: item,
            target: 'experts',
            departmentId: 'dept-17',
          });
        }
      }
    }

    for (const exp of experts) {
      const hay = `${exp.name} ${exp.profession} ${exp.commune} ${exp.quartier || ''}`.toLowerCase();
      if (hay.includes(q) && results.length < 18) {
        results.push({
          kind: 'expert',
          label: exp.name,
          sublabel: `${exp.profession} · ${exp.currentCommune || exp.commune}`,
          query: exp.profession,
          target: 'experts',
          expert: exp,
        });
      }
    }

    for (const mat of materials) {
      if (`${mat.name} ${mat.supplier}`.toLowerCase().includes(q) && results.length < 20) {
        results.push({
          kind: 'material',
          label: mat.name,
          sublabel: `${mat.supplier} · ${mat.commune}`,
          query: mat.name,
          target: 'market',
        });
      }
    }

    return results.slice(0, 8);
  }, [query, departments, experts, materials, t.deptsAndServicesTitle, lang]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowDropdown(false);
    const q = sanitizeUserInput(query, MAX_SEARCH_LENGTH);
    if (/sable|ciment|grue|perceuse|caillasse|bois|t[ôo]le|fer|gravier|brique|peinture|carrelage|mat[ée]riaux|boutique|sand|cement|zelu|mchanga|saruji/i.test(q)) {
      onSearchSubmit(q, 'market', undefined, referenceProvince, referenceCommune);
      return;
    }
    if (/emploi|stage|vendeuse|caissi[eè]re|chauffeur|comptable|d[eé]veloppeur|marketing|job|kazi|musala/i.test(q)) {
      onSearchSubmit(q, 'jobs', undefined, referenceProvince, referenceCommune);
      return;
    }
    onSearchSubmit(q, 'experts', undefined, referenceProvince, referenceCommune);
  };

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;

    if (!SpeechRec) {
      setAssistStatus(
        tx(
          lang,
          'Micro indisponible : tapez votre recherche ou appelez le +243 821 338 794.',
          'Micro ezali te : koma oyo ozali koluka to benga +243 821 338 794.',
          'Mic unavailable: type your search or call +243 821 338 794.',
          'Maikrofoni haipatikani: andika unachotafuta au piga +243 821 338 794.'
        )
      );
      speakNayo(
        tx(
          lang,
          'Tapez votre recherche ou appelez NAYOPRO.',
          'Koma oyo oluki to bengisa NAYOPRO.',
          'Type your search or call NAYOPRO.',
          'Andika utafutaji wako au piga simu NAYOPRO.'
        ),
        lang
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = lang === 'sw' ? 'sw-KE' : lang === 'en' ? 'en-US' : 'fr-FR';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      setListeningVoice(true);
      setAssistStatus(
        tx(
          lang,
          'Parlez maintenant (ex: "Plombier à Gombe")...',
          'Loba sikoyo (ndakisa: "Plombier na Gombe")...',
          'Speak now (e.g., "Plumber in Gombe")...',
          'Sema sasa (mfano: "Fundi bomba Gombe")...'
        )
      );

      rec.onresult = (event: any) => {
        const transcript = String(event?.results?.[0]?.[0]?.transcript || '').trim();
        setListeningVoice(false);
        if (!transcript) {
          setAssistStatus(
            tx(lang, 'Aucune parole détectée.', 'Mongongo eyokani te.', 'No speech detected.', 'Hakuna sauti iliyosikika.')
          );
          return;
        }
        const parsed = parseVoiceQuery(transcript);
        setQuery(parsed.keyword || transcript);
        setAssistStatus(`${t.searchBtn} : "${parsed.keyword || transcript}"`);
        api.trackAssistMode({ event: 'voice_search' }).catch(() => {});
        onSearchSubmit(parsed.keyword || transcript, 'experts', undefined, referenceProvince, parsed.commune || referenceCommune);
      };
      rec.onerror = () => {
        setListeningVoice(false);
        setAssistStatus(
          tx(
            lang,
            'Micro interrompu. Tapez votre recherche.',
            'Micro ekati. Koma oyo ozali koluka.',
            'Mic interrupted. Type your search.',
            'Maikrofoni imekatika. Andika unachotafuta.'
          )
        );
      };
      rec.onend = () => setListeningVoice(false);
      rec.start();
    } catch {
      setListeningVoice(false);
      setAssistStatus(
        tx(
          lang,
          'Impossible d’ouvrir le micro.',
          'Micro efungwami te.',
          'Unable to open microphone.',
          'Imeshindikana kufungua maikrofoni.'
        )
      );
    }
  };

  // UNIQUEMENT les Prestataires 3 à 5 étoiles en vedette (jamais toute la liste des experts sur l'accueil)
  const featuredTopProviders = useMemo(() => {
    const active = experts.filter(
      (e) =>
        e.subscriptionStatus === 'ACTIF' &&
        Number(e.reviewCount || 0) > 0 &&
        Number(e.rating || 0) >= 3.5
    );
    const sorted = [...active].sort((a, b) => {
      const aV = isExpertVerifiedStrict(a) ? 1 : 0;
      const bV = isExpertVerifiedStrict(b) ? 1 : 0;
      if (aV !== bV) return bV - aV;
      if (a.dispoNow !== b.dispoNow) return a.dispoNow ? -1 : 1;
      return b.rating - a.rating;
    });
    return sorted.slice(0, 6);
  }, [experts]);

  // Produits Marché publiés mis en avant
  const featuredMarket = useMemo(() => {
    const inStock = materials.filter((m) => {
      if (m.inStock !== true || m.visible === false) return false;
      const st = String(m.statut || m.status || '').trim().toLowerCase();
      if (st && st !== 'approuve' && st !== 'approuvee') return false;
      return true;
    });
    const flagged = inStock.filter((m) => m.featuredHome);
    if (flagged.length >= 4) return flagged.slice(0, 4);
    const merged = [...flagged];
    for (const m of inStock) {
      if (!merged.some((x) => x.id === m.id)) merged.push(m);
      if (merged.length >= 4) break;
    }
    return merged;
  }, [materials]);

  const [failedImages, setFailedImages] = useState<Record<string, true>>({});

  const filteredHomeExperts = useMemo(() => {
    const activeMaxPrice = maxPriceFilter > 0 ? maxPriceFilter : DEFAULT_MAX_PRICE_FILTER;
    const base = featuredTopProviders.length > 0 ? featuredTopProviders : experts;
    return base
      .filter((e) => {
        if (expertFilter === 'dispo') return e.dispoNow !== false && e.availability !== 'Occupé';
        if (expertFilter === 'proche') return true;
        if (expertFilter === 'pascher') return (e.priceCdf || 10000) <= activeMaxPrice;
        return true;
      })
      .slice(0, 6);
  }, [featuredTopProviders, experts, expertFilter, maxPriceFilter]);

  return (
    <div id="accueil" className="max-w-4xl mx-auto px-3 sm:px-6 pt-3 pb-16 sm:py-5 space-y-6 scroll-mt-24">
      {/* PANNEAU PUBLICITAIRE + BANNIÈRE PARTENAIRES (pilotés en direct par Règle 32) */}
      {(panneauEtat?.enabled !== false || partenairesConfig?.bannerEnabled !== false) && (
        <div className="space-y-3">
          {panneauEtat?.enabled !== false ? (
            <BillboardPanel
              ads={billboardAds}
              hasMoreAds={hasMoreAds}
              onLoadMoreAds={onLoadMoreAds}
              seamlessBottom={false}
              visitorZone={visitorZone}
              onAdViewed={onAdViewed}
              isAdmin={Boolean(isAdmin || currentUser?.role === 'ADMIN')}
              onDeleteAd={onDeleteAd}
            />
          ) : panneauEtat?.pauseMessage?.trim() ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 dark:bg-amber-950/30 dark:border-amber-800 px-4 py-3 text-center text-xs font-bold text-amber-900 dark:text-amber-200">
              {panneauEtat.pauseMessage.trim()}
            </div>
          ) : null}
          {partenairesConfig?.bannerEnabled !== false && (
            <PartnersBanner partners={partners} seamlessTop={false} />
          )}
        </div>
      )}

      <CmsPublicShowcaseSection
        items={cmsPublicContents}
        supportWhatsapp={siteSettings?.supportWhatsapp}
      />

      {/* 1. ACCUEIL SIMPLE : TITRE CLAIR + GRANDE BARRE DE RECHERCHE + MICRO + PHOTO */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-5 items-center">
          <div className="md:col-span-3 space-y-3 text-center md:text-left">
            <h1 className="font-display font-black text-2xl sm:text-3xl text-[#071A3E] dark:text-white leading-tight text-balance">
              {tr.title_home}
            </h1>
            <p className="text-sm sm:text-base font-semibold text-slate-600 dark:text-slate-300">
              {tr.subtitle_home}
            </p>
            <div className="flex flex-wrap items-center justify-center md:justify-start gap-2 text-xs font-bold text-slate-500 dark:text-slate-400">
              <span>{tr.stat_reviews}</span>
              <span aria-hidden="true">·</span>
              <span>+{experts.length} {tr.stat_verified_experts}</span>
              <span aria-hidden="true">·</span>
              <span>{Math.max(150, experts.length * 15)}+ {tr.stat_interventions}</span>
            </div>
          </div>

          <div className="md:col-span-2 rounded-2xl overflow-hidden bg-[#071A3E] h-40 sm:h-48 shadow-sm">
            {!failedImages['hero'] ? (
              <img
                src="https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=900&q=80"
                alt={tr.hero_img_alt}
                referrerPolicy="no-referrer"
                onError={() => setFailedImages((p) => ({ ...p, hero: true }))}
                className="w-full h-full object-cover object-center"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center text-white bg-[#071A3E]">
                <Search className="w-8 h-8 text-[#00C2A8] mb-2" />
                <p className="font-display font-black text-sm">NAYOPRO Kinshasa</p>
                <p className="text-xs text-slate-300 mt-1">{effectiveSlogan}</p>
              </div>
            )}
          </div>
        </div>

        {/* GRANDE BARRE DE RECHERCHE TRÈS FACILE */}
        <form onSubmit={handleSubmit} className="relative space-y-2.5">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="w-5 h-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={query}
                maxLength={MAX_SEARCH_LENGTH}
                onFocus={() => setShowDropdown(true)}
                onBlur={() => window.setTimeout(() => setShowDropdown(false), 180)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setShowDropdown(true);
                }}
                placeholder={t.searchPlaceholder}
                aria-label={t.searchBtn}
                className="w-full min-h-[48px] pl-11 pr-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 focus:border-[#00C2A8] focus:bg-white dark:focus:bg-slate-900 text-sm sm:text-base font-bold text-[#071A3E] dark:text-white outline-none transition-colors"
              />
            </div>
            <button
              type="submit"
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-display font-black text-sm sm:text-base shadow-sm transition-colors whitespace-nowrap shrink-0"
            >
              {t.searchBtn}
            </button>
          </div>

          {showDropdown && liveSuggestions.length > 0 && (
            <div className="absolute left-0 right-0 top-[54px] z-30 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl overflow-hidden divide-y divide-slate-100 dark:divide-slate-800">
              {liveSuggestions.map((s, idx) => (
                <button
                  key={`${s.kind}-${s.label}-${idx}`}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    setShowDropdown(false);
                    if (s.expert) {
                      onSelectExpert(s.expert);
                    } else {
                      onSearchSubmit(s.query, s.target, s.departmentId, referenceProvince, referenceCommune);
                    }
                  }}
                  className="w-full px-4 py-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-black text-[#071A3E] dark:text-white truncate">{s.label}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">{s.sublabel}</p>
                  </div>
                  <span className="text-xs font-black text-[#00C2A8] shrink-0">→</span>
                </button>
              ))}
            </div>
          )}

          {/* 2 BOUTONS SIMPLES D'AIDE RAPIDE : PARLER OU PHOTO */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleVoiceSearch}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl border font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors ${
                listeningVoice
                  ? 'bg-red-600 text-white border-red-600'
                  : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#071A3E] dark:text-white border-slate-200 dark:border-slate-700'
              }`}
            >
              <Mic className="w-4 h-4 text-[#00C2A8] shrink-0" />
              <span>{listeningVoice ? tx(lang, 'Parlez maintenant...', 'Loba sikoyo...', 'Speak now...', 'Sema sasa...') : t.voiceSearchBtn}</span>
            </button>

            <button
              type="button"
              onClick={onOpenProblemPhoto}
              className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-colors"
            >
              <Camera className="w-4 h-4 text-[#FFC107] shrink-0" />
              <span>{t.photoSearchBtn}</span>
            </button>
          </div>

          {assistStatus && (
            <p className="text-xs font-bold text-[#071A3E] dark:text-[#FFC107] bg-amber-50 dark:bg-slate-800 px-3 py-2 rounded-xl border border-amber-200 dark:border-slate-700">
              {assistStatus}
            </p>
          )}
        </form>
      </section>

      {/* 2. LES 4 GRANDS CHOIX PRINCIPAUX : CLAIRS ET DIRECTS */}
      <section aria-label={t.deptsAndServicesTitle} className="space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={() => onNavigateBlock('experts', 'experts')}
            className="min-h-[104px] bg-[#071A3E] hover:bg-[#0A2A5E] text-white rounded-2xl p-4 text-left shadow-sm transition-colors flex flex-col justify-between gap-2"
          >
            <Search className="w-6 h-6 text-[#00C2A8]" />
            <div>
              <p className="font-display font-black text-sm sm:text-base">{tr.nav_expert}</p>
              <p className="text-[11px] text-slate-300 font-medium mt-0.5">
                {tx(lang, 'Trouver un technicien', 'Luka moto ya mosala', 'Find a specialist', 'Tafuta fundi')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateBlock('market', 'marche')}
            className="min-h-[104px] bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] rounded-2xl p-4 text-left shadow-sm transition-colors flex flex-col justify-between gap-2"
          >
            <ShoppingBag className="w-6 h-6 text-[#071A3E]" />
            <div>
              <p className="font-display font-black text-sm sm:text-base">{tr.nav_market}</p>
              <p className="text-[11px] text-[#071A3E]/85 font-bold mt-0.5">
                {tx(lang, 'Acheter & Vendre', 'Kosomba & Koteka', 'Buy & Sell', 'Nunua & Uza')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateBlock('jobs', 'emploi')}
            className="min-h-[104px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-[#071A3E] dark:text-white rounded-2xl p-4 text-left shadow-sm transition-colors flex flex-col justify-between gap-2"
          >
            <Briefcase className="w-6 h-6 text-[#00C2A8]" />
            <div>
              <p className="font-display font-black text-sm sm:text-base">{tr.nav_jobs}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                {tx(lang, 'Offres & CV', 'Misala & CV', 'Jobs & CVs', 'Kazi & CV')}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigateBlock('companies', 'entreprises')}
            className="min-h-[104px] bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 border-2 border-slate-200 dark:border-slate-700 text-[#071A3E] dark:text-white rounded-2xl p-4 text-left shadow-sm transition-colors flex flex-col justify-between gap-2"
          >
            <Building2 className="w-6 h-6 text-[#071A3E] dark:text-[#FFC107]" />
            <div>
              <p className="font-display font-black text-sm sm:text-base">{tr.nav_companies}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5">
                {tx(lang, 'Sociétés & Pro', 'Ba Entreprises', 'Companies', 'Makampuni')}
              </p>
            </div>
          </button>
        </div>

        <button
          type="button"
          onClick={() => onOpenDeptsServices(t.ctaSearch)}
          className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[#071A3E] dark:text-white font-display font-black text-xs sm:text-sm flex items-center justify-between gap-2 transition-colors"
        >
          <span>{t.deptsAndServicesTitle}</span>
          <span className="text-[#00C2A8] font-black">
            {tx(
              lang,
              `Voir les ${departments.length} départements →`,
              `Tala bitape ${departments.length} →`,
              `View all ${departments.length} →`,
              `Ona zote ${departments.length} →`
            )}
          </span>
        </button>
      </section>

      {/* BANDE DORÉE CIEL OUVERT : MARCHÉ EN DIRECT + FORMULES + LIVES */}
      {cielOuvertActive && (
        <section className="space-y-2">
          <button
            type="button"
            onClick={() => onNavigateBlock('ciel-ouvert', 'ciel-ouvert')}
            className="w-full p-4 rounded-2xl text-left transition-all shadow-md flex items-center justify-between gap-3 bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 text-[#071A3E] ring-2 ring-amber-300"
          >
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 shadow-xs bg-[#071A3E] text-[#FFC107]">
                <Radio className="w-6 h-6 animate-pulse text-[#FFC107]" />
              </div>
              <div>
                <p className="font-display font-black text-sm sm:text-base tracking-tight text-[#071A3E]">
                  {cielOuvertBannerText}{cielOuvertLiveCount > 0 ? ` · ${cielOuvertLiveCount} LIVE(S)` : ''}
                </p>
                <p className="text-[11px] font-semibold opacity-90 mt-0.5">
                  Formules 2H / 6H / 10H / 24H · {cielOuvertHoursLabel} · {cielOuvertCommission}% Commission →
                </p>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-xl text-xs font-black shrink-0 shadow-xs bg-[#071A3E] text-[#FFC107]">
              ENTRER →
            </span>
          </button>
        </section>
      )}

      {/* STATUT ABONNEMENT 4 DURÉES EXACTES (1J 24h · 4J · 1S 7J · 1M 30J) + RENOUVELER */}
      <SubscriptionStatusWidget
        currentUser={currentUser}
        compact
        contextLabel="Accueil"
        onRenewSubscription={(planId) => {
          if (onOpenSubscription) onOpenSubscription(planId);
          else onNavigateBlock('profile');
        }}
      />

      {/* CARTE BLANCHE QR CODE OFFICIEL */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 shadow-sm text-center space-y-4">
        <h2 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
          Scannez pour ouvrir NAYOPRO
        </h2>
        <div className="flex justify-center">
          <img
            src="/assets/aistudio/t_l_chargement_65007543.png"
            alt="QR Code officiel NAYOPRO"
            className="w-48 h-48 sm:w-56 sm:h-56 object-contain rounded-2xl border border-slate-100 p-2 bg-white shadow-sm"
          />
        </div>
        <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
          Scannez avec l'appareil photo - www.nayopro.pro
        </p>
      </section>

      {/* 3. GUIDE RAPIDE EN 3 ÉTAPES POUR DÉBUTANTS */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white">
            {t.howItWorksTitle}
          </h2>
          <button
            type="button"
            onClick={() => speakNayo(t.voiceWelcome, lang)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#071A3E] dark:text-white hover:bg-slate-200"
          >
            <Volume2 className="w-3.5 h-3.5 text-[#00C2A8]" />
            <span>{t.listenBtn}</span>
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
            <p className="font-black text-[#071A3E] dark:text-[#FFC107]">{t.howStep1Title}</p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t.howStep1Desc}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
            <p className="font-black text-[#071A3E] dark:text-[#FFC107]">{t.howStep2Title}</p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t.howStep2Desc}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 space-y-1">
            <p className="font-black text-[#071A3E] dark:text-[#FFC107]">{t.howStep3Title}</p>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{t.howStep3Desc}</p>
          </div>
        </div>
      </section>

      {/* 4. SERVICES POPULAIRES (CLAIRS, TEXTES COURTS, 1 GROS BOUTON PAR CARTE) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2 px-1">
          <h2 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
            {tr.services_popular_title}
          </h2>
          <button
            type="button"
            onClick={() => onNavigateBlock('experts', 'experts')}
            className="text-xs sm:text-sm font-black text-[#1490A8] hover:underline whitespace-nowrap shrink-0"
          >
            {tr.experts_see_more}
          </button>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            {
              key: 'plumber',
              searchTerm: 'Plombier',
              title: tr.svc_plumber_title,
              price: `${tr.service_from_prefix} 10.000 CDF`,
              img: 'https://images.unsplash.com/photo-1584622650111-993a426fbf0a?auto=format&fit=crop&w=500&q=75',
            },
            {
              key: 'mason',
              searchTerm: 'Maçon',
              title: tr.svc_mason_title,
              price: `${tr.service_from_prefix} 15.000 CDF`,
              img: 'https://images.unsplash.com/photo-1541888946425-d0fbb18f064f?auto=format&fit=crop&w=500&q=75',
            },
            {
              key: 'electrician',
              searchTerm: 'Électricien',
              title: tr.svc_electrician_title,
              price: `${tr.service_from_prefix} 10.000 CDF`,
              img: 'https://images.unsplash.com/photo-1621905251189-08b45d6a269e?auto=format&fit=crop&w=500&q=75',
            },
            {
              key: 'mechanic',
              searchTerm: 'Mécanicien',
              title: tr.svc_mechanic_title,
              price: `${tr.service_from_prefix} 15.000 CDF`,
              img: 'https://images.unsplash.com/photo-1486006920555-c77dce18193b?auto=format&fit=crop&w=500&q=75',
            },
            {
              key: 'carpenter',
              searchTerm: 'Menuisier',
              title: tr.svc_carpenter_title,
              price: `${tr.service_from_prefix} 12.000 CDF`,
              img: 'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=500&q=75',
            },
            {
              key: 'painter',
              searchTerm: 'Peintre',
              title: tr.svc_painter_title,
              price: `${tr.service_from_prefix} 10.000 CDF`,
              img: 'https://images.unsplash.com/photo-1589939705384-5185137a7f0f?auto=format&fit=crop&w=500&q=75',
            },
            {
              key: 'hairdresser',
              searchTerm: 'Coiffeur',
              title: tr.svc_hairdresser_title,
              price: `${tr.service_from_prefix} 8.000 CDF`,
              img: 'https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=500&q=75',
            },
            {
              key: 'photographer',
              searchTerm: 'Photographe',
              title: tr.svc_photographer_title,
              price: `${tr.service_from_prefix} 20.000 CDF`,
              img: 'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=500&q=75',
            },
          ].map((svc) => (
            <div
              key={svc.key}
              className="bg-white dark:bg-slate-900 rounded-2xl p-3.5 flex flex-col justify-between gap-3 border border-slate-200 dark:border-slate-800 shadow-xs"
            >
              <div>
                {!lightMode && !failedImages[svc.key] && (
                  <div className="mb-2.5 rounded-xl overflow-hidden h-28 bg-slate-100 dark:bg-slate-800">
                    <img
                      src={svc.img}
                      alt={svc.title}
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((p) => ({ ...p, [svc.key]: true }))}
                      className="w-full h-full object-cover object-center"
                    />
                  </div>
                )}
                <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white">{svc.title}</h3>
                <p className="text-xs font-extrabold text-[#1490A8] mt-0.5 tabular-nums">{svc.price}</p>
              </div>

              <button
                type="button"
                onClick={() => onSearchSubmit(svc.searchTerm, 'experts', undefined, referenceProvince, referenceCommune)}
                className="w-full min-h-[40px] bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-display font-bold py-2 px-3 rounded-xl text-xs text-center transition-colors"
              >
                {tr.service_btn_find_nayo}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 5. GROS BOUTON VERT : BESOIN D'AIDE ? APPELEZ NAYOPRO */}
      <section>
        <a
          href={`tel:${supportPhoneRaw}`}
          onClick={() => {
            api
              .logCall({
                targetName: 'Direction NAYOPRO',
                service: 'Gros Bouton Vert Accueil',
                sourceBlock: 'home-call-green',
              })
              .catch(() => {});
          }}
          className="w-full min-h-[56px] px-5 py-3.5 rounded-2xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-display font-black text-base sm:text-lg flex flex-wrap items-center justify-center gap-3 shadow-md transition-colors"
        >
          <Phone className="w-5 h-5 shrink-0" />
          <span>{t.callHelpBtn}</span>
          <span className="text-xs sm:text-sm font-mono-num font-extrabold bg-white/80 px-2.5 py-0.5 rounded-lg">
            {BRAND_INFO.phoneDisplay}
          </span>
        </a>
      </section>

      {/* 6. PRODUITS DU MARCHÉ */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white tracking-tight">
            {tx(
              lang,
              'Produits Marché disponibles',
              'Biloko ya Zando',
              'Market Products Available',
              'Bidhaa za Soko'
            )}
          </h2>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateBlock('market', 'louer')}
              className="text-xs font-black text-[#071A3E] dark:text-[#FFC107] hover:underline whitespace-nowrap"
            >
              {tx(lang, 'Louer engin →', 'Futela Engin →', 'Rent Machine →', 'Kodi Mitambo →')}
            </button>
            <button
              type="button"
              onClick={() => onNavigateBlock('market', 'marche')}
              className="text-xs sm:text-sm font-black text-[#00C2A8] hover:underline whitespace-nowrap shrink-0"
            >
              {t.seeAllMarketBtn} →
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {featuredMarket.map((mat) => (
            <div
              key={mat.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-3 flex flex-col justify-between gap-2.5 shadow-xs"
            >
              <div className="space-y-2">
                {!lightMode &&
                  (mat.photoDataUrl && !failedImages[mat.id] ? (
                    <img
                      src={mat.photoDataUrl}
                      alt={mat.name}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedImages((p) => ({ ...p, [mat.id]: true }))}
                      className="w-full h-28 object-cover rounded-xl border border-slate-100 dark:border-slate-800"
                    />
                  ) : (
                    <MaterialVisual visualKey={mat.visualKey} name={mat.name} />
                  ))}

                <div>
                  <h3 className="font-display font-extrabold text-xs sm:text-sm text-[#071A3E] dark:text-white leading-snug line-clamp-2">
                    {mat.name}
                  </h3>
                  <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {mat.supplier}
                  </p>
                </div>

                {mat.isRental && mat.pricePerDayCdf ? (
                  <div className="text-xs sm:text-sm font-black text-[#071A3E] dark:text-[#FFC107] font-mono-num">
                    {mat.pricePerDayCdf.toLocaleString('fr-FR')} Fc / {tx(lang, 'jour', 'mokolo', 'day', 'siku')}
                  </div>
                ) : (
                  <MultiPrice amountCdf={mat.priceCdf} size="sm" />
                )}
              </div>

              <button
                type="button"
                onClick={() => onReserveMarketItem(mat)}
                className="w-full min-h-[40px] px-2.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black transition-colors"
              >
                {t.addReserveBtn}
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 7. EXPERTS RECOMMANDÉS (SECTION UNIQUE, CLAIRE, BOUTONS APPELER & WHATSAPP BIEN VISIBLES) */}
      {filteredHomeExperts.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white tracking-tight">
              {tr.experts_top_rated_title}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateBlock('experts', 'experts')}
              className="text-xs sm:text-sm font-black text-[#00C2A8] hover:underline whitespace-nowrap shrink-0"
            >
              {tx(lang, 'Voir tous les experts →', 'Tala ba experts nyonso →', 'See all experts →', 'Ona wataalamu wote →')}
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto py-1">
            {(() => {
              const activeMaxPrice = maxPriceFilter > 0 ? maxPriceFilter : DEFAULT_MAX_PRICE_FILTER;
              return [
                { id: 'all', label: tr.filter_all },
                { id: 'dispo', label: tr.filter_available },
                { id: 'proche', label: tr.filter_nearby },
                { id: 'pascher', label: `${tr.filter_under_prefix} ${formatSpaced(activeMaxPrice)} CDF` },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExpertFilter(f.id as 'all' | 'dispo' | 'proche' | 'pascher')}
                  className={`whitespace-nowrap px-3.5 py-2 rounded-xl border text-xs font-bold transition-colors ${
                    expertFilter === f.id
                      ? 'bg-[#071A3E] text-white border-[#071A3E]'
                      : 'bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {f.label}
                </button>
              ));
            })()}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {filteredHomeExperts.map((expert) => {
              const isVerified = isExpertVerifiedStrict(expert);
              const isBusy = expert.availability === 'Occupé';
              const photo = expert.avatarDataUrl || expert.photoUrl;

              return (
                <div
                  key={expert.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 shadow-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3">
                      {!lightMode && (
                        <div
                          onClick={() => onSelectExpert(expert)}
                          className="w-14 h-14 rounded-2xl overflow-hidden bg-[#071A3E] text-white flex items-center justify-center font-black shrink-0 cursor-pointer border border-slate-200 dark:border-slate-700"
                        >
                          {photo && !failedImages[`exp-${expert.id}`] ? (
                            <img
                              src={photo}
                              alt={expert.name}
                              referrerPolicy="no-referrer"
                              onError={() => setFailedImages((p) => ({ ...p, [`exp-${expert.id}`]: true }))}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span>{expert.name.slice(0, 2).toUpperCase()}</span>
                          )}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <button
                          type="button"
                          onClick={() => onSelectExpert(expert)}
                          className="text-left font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white hover:underline truncate block w-full"
                        >
                          {expert.name}
                        </button>
                        <p className="text-xs font-extrabold text-[#1490A8] truncate">{expert.profession}</p>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-600 dark:text-slate-300">
                          {Number(expert.reviewCount || 0) > 0 && Number(expert.rating || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-500 tabular-nums">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {Number(expert.rating).toFixed(1)}
                            </span>
                          )}
                          {isVerified && (
                            <>
                              {Number(expert.reviewCount || 0) > 0 && Number(expert.rating || 0) > 0 && (
                                <span aria-hidden="true">·</span>
                              )}
                              <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-bold">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {t.verifiedBadgeLabel}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300 pt-1.5 border-t border-slate-100 dark:border-slate-800">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        {expert.currentCommune || expert.commune}
                      </span>
                      <span className="font-black text-[#071A3E] dark:text-white shrink-0 tabular-nums">
                        {expert.priceCdf ? formatPrimary(expert.priceCdf) : expert.priceLabel}
                      </span>
                    </div>
                  </div>

                  {hasCardPhone(expert.whatsapp || expert.phone) ? (
                    <div className="grid grid-cols-2 gap-2">
                      {isBusy ? (
                        <button
                          type="button"
                          disabled
                          className="min-h-[42px] rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-black flex items-center justify-center gap-1 cursor-not-allowed"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {t.busyBadgeLabel}
                        </button>
                      ) : (
                        <a
                          href={getContactGoUrl('provider', expert.id, 'tel', undefined, 'home-featured')}
                          className="min-h-[42px] rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-black flex items-center justify-center gap-1.5"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#FFC107]" />
                          {t.callNormalBtn}
                        </a>
                      )}
                      <a
                        href={getContactGoUrl(
                          'provider',
                          expert.id,
                          'whatsapp',
                          tx(
                            lang,
                            `Bonjour ${expert.name}, je vous contacte via NAYOPRO (${expert.profession}).`,
                            `Mbote ${expert.name}, nabengi yo na nzela ya NAYOPRO (${expert.profession}).`,
                            `Hello ${expert.name}, I am contacting you via NAYOPRO (${expert.profession}).`,
                            `Habari ${expert.name}, nawasiliana nawe kupitia NAYOPRO (${expert.profession}).`
                          ),
                          'home-featured'
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {t.whatsappBtn}
                      </a>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectExpert(expert)}
                      className="w-full min-h-[42px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {tx(lang, 'Contacter via la plateforme', 'Solola na NAYOPRO', 'Contact via platform', 'Wasiliana kupitia NAYOPRO')}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 7. OPPORTUNITÉS NAYOPRO : 2 CARTES BIEN SÉPARÉES */}
      <section aria-label={tx(lang, 'Opportunités NAYOPRO', 'Ba Opportunités NAYOPRO', 'NAYOPRO Opportunities', 'Fursa za NAYOPRO')} className="space-y-3">
        <h2 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white tracking-tight">
          {tx(lang, 'Opportunités NAYOPRO', 'Ba Opportunités NAYOPRO', 'NAYOPRO Opportunities', 'Fursa za NAYOPRO')}
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border-2 border-[#00C2A8]/50 p-5 flex flex-col justify-between gap-4 shadow-sm">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#00C2A8]/15 text-[#071A3E] dark:text-[#00C2A8] text-[11px] font-black uppercase">
                <Store className="w-3.5 h-3.5" />
                {tx(
                  lang,
                  'Devenir Prestataire / Vendeur / Fournisseur',
                  'Koma Prestataire / Moteki / Fournisseur',
                  'Become Provider / Seller / Supplier',
                  'Kuwa Mtaalamu / Muuzaji / Msambazaji'
                )}
              </span>
              <h3 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white">
                {tx(
                  lang,
                  'Prestataire / Vendeur / Fournisseur',
                  'Moto ya Mosala / Moteki / Fournisseur',
                  'Provider / Seller / Supplier',
                  'Mtaalamu / Muuzaji / Msambazaji'
                )}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {tx(
                  lang,
                  'Recevez des demandes de clients à Kinshasa, vendez vos matériaux ou publiez vos produits sur le Marché.',
                  'Zwa basɛngi ya ba clients na Kinshasa, teka bisaleli to biloko na yo na Zando.',
                  'Receive client requests in Kinshasa, sell your materials or list products on the Market.',
                  'Pokea maombi ya wateja Kinshasa, uza vifaa vyako au tangaza bidhaa Sokoni.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenAuthMode) onOpenAuthMode('devenir', 'vendeur');
                else onNavigateBlock('profile', 'vendeur');
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-sm transition-colors"
            >
              {t.registerBtn}
            </button>
          </div>

          <div className="bg-[#071A3E] text-white rounded-2xl border-2 border-[#FFC107]/60 p-5 flex flex-col justify-between gap-4 shadow-md">
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#FFC107] text-[#071A3E] text-[11px] font-black uppercase">
                <Building2 className="w-3.5 h-3.5" />
                {tx(lang, 'Espace Entreprises Kinshasa', 'Esika ya Ba Entreprises Kinshasa', 'Kinshasa Companies Space', 'Eneo la Makampuni Kinshasa')}
              </span>
              <h3 className="font-display font-black text-base sm:text-lg text-white">
                {tx(lang, 'Entreprise', 'Entreprise', 'Company', 'Kampuni')}
              </h3>
              <p className="text-xs text-slate-200 leading-relaxed">
                {tx(
                  lang,
                  'Publiez vos offres de vente, services ou recrutement, consultez les CVs reçus et gérez vos campagnes publicitaires.',
                  'Bimisa ba offres ya koteka, misala to koluka basali, tala ba CVs mpe sala ba pubs na yo.',
                  'Post your sales, services or hiring offers, review received CVs and manage your ad campaigns.',
                  'Chapisha ofa za mauzo, huduma au ajira, kagua CV zilizotumwa na dhibiti matangazo yako.'
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (onOpenAuthMode) onOpenAuthMode('entreprise', 'entreprise-form');
                else onNavigateBlock('companies', 'entreprises');
              }}
              className="w-full min-h-[44px] rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] font-black text-sm transition-colors"
            >
              {tx(lang, 'Inscrire mon Entreprise', 'Komisa Entreprise na Ngai', 'Register My Company', 'Sajili Kampuni Yangu')}
            </button>
          </div>
        </div>
      </section>

      {/* 8. CONVERSION MOBILE : QR CODE NAYO.PRO + OUVRIR SUR WHATSAPP + STORES */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
        <div className="flex flex-col sm:flex-row items-center gap-5">
          <div
            className="rounded-xl bg-white p-2 border-2 border-[#071A3E]/20 shadow-sm inline-flex items-center justify-center shrink-0"
            aria-label={tx(lang, 'Scanner QR Code NAYOPRO', 'Scan QR Code NAYOPRO', 'Scan NAYOPRO QR Code', 'Changanua QR Code NAYOPRO')}
          >
            <img
              src="/assets/aistudio/t_l_chargement_65007543.png"
              alt="QR Code officiel NAYOPRO"
              width={116}
              height={116}
              className="w-[116px] h-[116px] object-contain block"
            />
          </div>
          <div className="flex-1 text-center sm:text-left space-y-2.5 min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#00C2A8] uppercase tracking-wider">
              <Smartphone className="w-4 h-4" />
              {tx(
                lang,
                'Emportez NAYOPRO partout à Kinshasa',
                'Mema NAYOPRO bisika nyonso na Kinshasa',
                'Take NAYOPRO everywhere in Kinshasa',
                'Beba NAYOPRO popote Kinshasa'
              )}
            </div>
            <h3 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white">
              {tx(
                lang,
                'Scannez pour ouvrir NAYOPRO sur votre téléphone',
                'Scan mpo na kofungola NAYOPRO na téléphone na yo',
                'Scan to open NAYOPRO on your phone',
                'Changanua kufungua NAYOPRO kwenye simu yako'
              )}
            </h3>
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
              <a
                href={buildWhatsAppLink(
                  tx(
                    lang,
                    `Découvrez NAYOPRO à Kinshasa : ${APP_SHARE_URL}`,
                    `Tala NAYOPRO na Kinshasa : ${APP_SHARE_URL}`,
                    `Discover NAYOPRO in Kinshasa: ${APP_SHARE_URL}`,
                    `Gundua NAYOPRO Kinshasa: ${APP_SHARE_URL}`
                  ),
                  supportPhoneRaw
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{tx(lang, 'Ouvrir sur WhatsApp', 'Fungola na WhatsApp', 'Open on WhatsApp', 'Fungua kwa WhatsApp')}</span>
                <ExternalLink className="w-3 h-3 opacity-80" />
              </a>
              <a
                href="https://play.google.com/store"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold hover:opacity-90"
              >
                Google Play
              </a>
              <a
                href="https://www.apple.com/app-store/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl bg-slate-800 text-white text-xs font-bold hover:opacity-90"
              >
                App Store
              </a>
              <a
                href="https://appgallery.huawei.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold"
              >
                AppGallery
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
