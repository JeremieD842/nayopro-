import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Camera,
  Car,
  CheckCircle2,
  Compass,
  Droplets,
  Factory,
  Heart,
  Home,
  Laptop,
  Layers,
  MapPin,
  MessageCircle,
  Phone,
  ShieldAlert,
  Sofa,
  Sparkles,
  Sprout,
  Star,
  Store,
  Sun,
  Tractor,
  Truck,
  Utensils,
  Wrench,
  X,
} from 'lucide-react';
import type { DepartmentItem, ExpertProfile } from '../types.ts';
import { BRAND_INFO, isExpertVerifiedStrict } from '../data/kinshasaData.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import { useCurrency } from '../lib/currency.tsx';
import { getContactGoUrl } from '../lib/api.ts';
import { hasCardPhone } from '../lib/cardFormat.ts';
import { FOLLOW_UPDATED_EVENT, isFollowingId, toggleFollowId } from '../lib/captureValidation.ts';
import {
  getLocalizedDeptDesc,
  getLocalizedDeptName,
  getLocalizedService,
} from '../lib/translations/departments.ts';

interface DepartmentsServicesBrowserProps {
  departments: DepartmentItem[];
  providers: ExpertProfile[];
  initialDepartmentId?: string | null;
  modeLabel?: string;
  onClose?: () => void;
  onSelectProvider?: (provider: ExpertProfile) => void;
}

function getDeptIcon(iconKey: string) {
  switch (iconKey) {
    case 'building':
      return Building2;
    case 'layers':
      return Layers;
    case 'tractor':
      return Tractor;
    case 'home':
      return Home;
    case 'compass':
      return Compass;
    case 'wrench':
      return Wrench;
    case 'car':
      return Car;
    case 'sun':
      return Sun;
    case 'droplets':
      return Droplets;
    case 'sparkles':
      return Sparkles;
    case 'sofa':
      return Sofa;
    case 'heart':
      return Heart;
    case 'laptop':
      return Laptop;
    case 'camera':
      return Camera;
    case 'truck':
      return Truck;
    case 'sprout':
      return Sprout;
    case 'factory':
      return Factory;
    case 'store':
      return Store;
    case 'briefcase':
      return Briefcase;
    case 'utensils':
      return Utensils;
    default:
      return Wrench;
  }
}

function normalizeStr(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const DepartmentsServicesBrowser: React.FC<DepartmentsServicesBrowserProps> = ({
  departments,
  providers,
  initialDepartmentId = null,
  modeLabel,
  onClose,
  onSelectProvider,
}) => {
  const { lang, t, lightMode } = useLanguage();
  const { formatPrimary } = useCurrency();

  const sortedDepartments = useMemo(
    () =>
      [...(Array.isArray(departments) ? departments : [])]
        .filter((d) => d && d.active !== false)
        .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)),
    [departments]
  );

  // CLIC 1 = ouvre la BANDE EN BAS pour ce département (bandDeptId)
  // CLIC 2 = sélectionne le service et affiche DIRECTEMENT les experts sans descendre
  const [bandDeptId, setBandDeptId] = useState<string | null>(initialDepartmentId);
  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(initialDepartmentId);
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [autreOpen, setAutreOpen] = useState(false);
  const [autreCustomText, setAutreCustomText] = useState('');
  const [, setFollowTick] = useState(0);

  useEffect(() => {
    const onFollowChange = () => setFollowTick((n) => n + 1);
    window.addEventListener(FOLLOW_UPDATED_EVENT, onFollowChange);
    return () => window.removeEventListener(FOLLOW_UPDATED_EVENT, onFollowChange);
  }, []);

  const bandDept = useMemo(
    () => sortedDepartments.find((d) => d.id === bandDeptId) || null,
    [sortedDepartments, bandDeptId]
  );

  const selectedDept = useMemo(
    () => sortedDepartments.find((d) => d.id === selectedDeptId) || null,
    [sortedDepartments, selectedDeptId]
  );

  const activeProviders = useMemo(
    () => (Array.isArray(providers) ? providers : []).filter((p) => p && p.subscriptionStatus === 'ACTIF'),
    [providers]
  );

  const countByDept = useMemo(() => {
    const map = new Map<string, number>();
    for (const d of sortedDepartments) {
      map.set(
        d.id,
        activeProviders.filter((p) => p.departmentId === d.id).length
      );
    }
    return map;
  }, [sortedDepartments, activeProviders]);

  const filteredProviders = useMemo(() => {
    if (!selectedDept || !selectedService) return [];
    const inDept = activeProviders.filter((p) => p.departmentId === selectedDept.id);
    if (selectedService === '__ALL__') {
      return inDept;
    }

    const rawQ = normalizeStr(String(selectedService || ''));
    const locQ = normalizeStr(getLocalizedService(String(selectedService || ''), lang));
    const tokens = Array.from(
      new Set([
        ...rawQ.split(/[\s/&,()-]+/).filter((w) => w.length >= 3),
        ...locQ.split(/[\s/&,()-]+/).filter((w) => w.length >= 3),
      ])
    );

    const matches = activeProviders.filter((p) => {
      const servicesArr = Array.isArray(p.servicesList) ? p.servicesList : [];
      const activitiesArr = Array.isArray(p.activities) ? p.activities : [];
      const hay = normalizeStr(
        `${p.profession || ''} ${p.description || ''} ${servicesArr.join(' ')} ${activitiesArr.join(' ')}`
      );
      if (hay.includes(rawQ) || (locQ && hay.includes(locQ))) return true;
      return tokens.some((tok) => hay.includes(tok));
    });

    return [...matches].sort((a, b) => {
      const aDept = a.departmentId === selectedDept.id ? 0 : 1;
      const bDept = b.departmentId === selectedDept.id ? 0 : 1;
      if (aDept !== bDept) return aDept - bDept;
      return (Number(b.rating) || 5) - (Number(a.rating) || 5);
    });
  }, [selectedDept, selectedService, activeProviders, lang]);

  const cleanBandDeptName = bandDept
    ? getLocalizedDeptName(bandDept, lang).replace(/^\d+\.\s*/, '')
    : '';

  const cleanSelectedDeptName = selectedDept
    ? getLocalizedDeptName(selectedDept, lang).replace(/^\d+\.\s*/, '')
    : '';

  const displaySelectedService =
    selectedService && selectedService !== '__ALL__'
      ? getLocalizedService(selectedService, lang)
      : '';

  return (
    <div id="depts" className="w-full space-y-4 scroll-mt-24">
      <div className="flex items-center justify-between gap-3 bg-[#071A3E] text-white rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-2.5 min-w-0">
          {selectedService && (
            <button
              type="button"
              onClick={() => {
                setSelectedService(null);
                setBandDeptId(selectedDeptId);
              }}
              className="p-2 rounded-xl bg-white/10 hover:bg-white/20 transition-colors shrink-0"
              aria-label={tx(lang, 'Retour', 'Zonga', 'Back', 'Rudi')}
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-black tracking-tight truncate">
              {displaySelectedService
                ? displaySelectedService
                : selectedService === '__ALL__' && selectedDept
                  ? cleanSelectedDeptName
                  : t.deptsAndServicesTitle}
            </h2>
            <p className="text-xs text-slate-300 truncate">
              {selectedService
                ? `${filteredProviders.length} ${tx(lang, 'expert(s) près de toi · sans passer par la carte', 'expert(s) pembeni na yo', 'expert(s) near you', 'wataalamu karibu nawe')}`
                : modeLabel || tx(lang, '2 clics rapides : Clic 1 Département → Clic 2 Service = Experts directs', 'Finika 2 : Etape 1 → Mosala 2 = Experts', '2 quick clicks: Dept → Service = Direct Experts', 'Mibofyo 2: Idara → Huduma = Wataalamu')}
            </p>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
            aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* CLIC 2 EFFECTUÉ : PRÉSENTATION DIRECTE DES EXPERTS DU SERVICE CHOISI SANS DESCENDRE */}
      {selectedDept && selectedService ? (
        <div id="service-providers" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#00C2A8]/15 border border-[#00C2A8]/40 rounded-2xl px-4 py-2.5 text-xs">
            <span className="font-black text-[#071A3E] dark:text-white">
              {cleanSelectedDeptName} → {displaySelectedService || tx(lang, 'Tous les experts', 'Ba experts nyonso', 'All experts', 'Wataalamu wote')}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBandDeptId(selectedDept.id);
                }}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-bold text-[#071A3E] dark:text-white"
              >
                {tx(lang, 'Changer de service', 'Bongola mosala', 'Change service', 'Badili huduma')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedService(null);
                  setSelectedDeptId(null);
                  setBandDeptId(null);
                }}
                className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black"
              >
                {tx(lang, '20 Départements', 'Bitape 20', '20 Departments', 'Idara 20')}
              </button>
            </div>
          </div>

          {filteredProviders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border-2 border-[#FFC107] rounded-2xl p-6 text-center space-y-4 shadow-sm">
              <p className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white leading-relaxed">
                {tx(
                  lang,
                  'Aucun prestataire pour ce service dans votre zone pour le moment - Appeler NAYOPRO +243 821 338 794',
                  'Moto ya mosala mpo na service oyo azali nanu te sikoyo - Bengisa NAYOPRO +243 821 338 794',
                  'No provider for this service at the moment - Call NAYOPRO +243 821 338 794',
                  'Hakuna mtaalamu wa huduma hii kwa sasa - Piga Simu NAYOPRO +243 821 338 794'
                )}
              </p>
              <a
                href={`tel:+${BRAND_INFO.phoneRaw}`}
                className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-sm shadow-sm"
              >
                <Phone className="w-4 h-4" />
                <span>{t.callHelpBtn} {BRAND_INFO.phoneDisplay}</span>
              </a>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredProviders.map((exp) => {
                const isVerified = isExpertVerifiedStrict(exp);
                const isBusy = exp.availability === 'Occupé';
                const photo = exp.avatarDataUrl || exp.photoUrl;
                const expDept = sortedDepartments.find((d) => d.id === exp.departmentId);
                const deptName = expDept
                  ? getLocalizedDeptName(expDept, lang).replace(/^\d+\.\s*/, '')
                  : cleanSelectedDeptName;
                const followed = isFollowingId(exp.id);

                return (
                  <div
                    key={exp.id}
                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-sm flex flex-col justify-between gap-3"
                  >
                    <div className="flex gap-3.5">
                      {!lightMode && (
                        <div className="w-20 h-20 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0 border border-slate-200 dark:border-slate-700">
                          {photo ? (
                            <img src={photo} alt={exp.name} className="w-full h-full object-cover" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center font-black text-xl text-[#071A3E] dark:text-white">
                              {(exp.name || 'EX').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <h3
                            onClick={() => onSelectProvider?.(exp)}
                            className="text-base font-black text-[#071A3E] dark:text-white cursor-pointer hover:underline truncate"
                          >
                            {exp.name || 'Expert NAYOPRO'}
                          </h3>
                          <button
                            type="button"
                            onClick={() => toggleFollowId(exp.id)}
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black shrink-0 transition-colors ${
                              followed
                                ? 'bg-[#071A3E] text-[#FFC107]'
                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            <Heart className={`w-3 h-3 ${followed ? 'fill-[#FFC107] text-[#FFC107]' : ''}`} />
                            <span>{followed ? tx(lang, 'Suivi ✓', 'Olandaki ✓', 'Following ✓', 'Unamfuata ✓') : tx(lang, 'Suivre', 'Landa', 'Follow', 'Fuata')}</span>
                          </button>
                        </div>

                        <div className="text-xs font-extrabold text-[#00C2A8] truncate">
                          {getLocalizedService(exp.profession || 'Prestataire', lang)} · {deptName}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          {isVerified && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 font-black">
                              <CheckCircle2 className="w-3 h-3" />
                              {t.verifiedBadgeLabel}
                            </span>
                          )}
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-black ${
                              isBusy
                                ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300'
                                : 'bg-[#FFC107]/30 text-[#071A3E] dark:text-amber-300'
                            }`}
                          >
                            {isBusy ? t.busyBadgeLabel : t.availableBadgeLabel}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600 dark:text-slate-300 pt-0.5">
                          {Number(exp.reviewCount || 0) > 0 && Number(exp.rating || 0) > 0 && (
                            <span className="inline-flex items-center gap-1 font-bold text-amber-500">
                              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                              {Number(exp.rating).toFixed(1)} ({Number(exp.reviewCount)})
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {exp.commune}
                            {exp.quartier ? ` · ${exp.quartier}` : ''}
                          </span>
                          <span className="font-black text-[#071A3E] dark:text-white">
                            {exp.priceCdf ? formatPrimary(exp.priceCdf) : translateDynamicContent(exp.priceLabel || '', lang)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100 dark:border-slate-800">
                      {hasCardPhone(exp.whatsapp || exp.phone) ? (
                        <>
                          {isBusy ? (
                            <button
                              type="button"
                              disabled
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 text-xs font-black cursor-not-allowed"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" />
                              {t.busyBadgeLabel}
                            </button>
                          ) : (
                            <a
                              href={getContactGoUrl('provider', exp.id, 'tel', undefined, 'depts_services')}
                              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-black"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              {t.callNormalBtn}
                            </a>
                          )}
                          <a
                            href={getContactGoUrl(
                              'provider',
                              exp.id,
                              'whatsapp',
                              tx(
                                lang,
                                `Bonjour ${exp.name}, je vous contacte depuis NAYOPRO (${deptName}).`,
                                `Mbote ${exp.name}, nabengi yo na NAYOPRO (${deptName}).`,
                                `Hello ${exp.name}, I am contacting you via NAYOPRO (${deptName}).`,
                                `Habari ${exp.name}, nawasiliana nawe kupitia NAYOPRO (${deptName}).`
                              ),
                              'depts_services'
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-500 text-[#071A3E] text-xs font-black"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            {t.whatsappBtn}
                          </a>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectProvider?.(exp)}
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-500 text-[#071A3E] text-xs font-black"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          {tx(lang, 'Contacter via la plateforme', 'Solola na NAYOPRO', 'Contact via platform', 'Wasiliana kupitia NAYOPRO')}
                        </button>
                      )}
                      {onSelectProvider && (
                        <button
                          type="button"
                          onClick={() => onSelectProvider(exp)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-black hover:bg-amber-300"
                        >
                          {tx(lang, 'Réserver / Devis', 'Bomba / Devis', 'Book / Quote', 'Hifadhi / Bei')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* GRILLE DES 20 DÉPARTEMENTS EXACTS */
        <div className="grid grid-cols-2 gap-3">
          {sortedDepartments.map((dept) => {
            const Icon = getDeptIcon(dept.iconKey);
            const count = countByDept.get(dept.id) || 0;
            const cleanName = getLocalizedDeptName(dept, lang).replace(/^\d+\.\s*/, '');
            const orderLabel = String(dept.order || 0).padStart(2, '0');
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => {
                  setBandDeptId(dept.id);
                }}
                className={`flex flex-col items-start justify-between gap-2 p-3.5 rounded-2xl border bg-white dark:bg-slate-900 hover:border-[#00C2A8] hover:shadow-md transition-all text-left ${
                  bandDeptId === dept.id
                    ? 'border-[#00C2A8] ring-2 ring-[#00C2A8]/30'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="flex items-center justify-between w-full gap-2">
                  <div className="w-10 h-10 rounded-xl bg-[#071A3E] text-[#FFC107] flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300">
                    {count} {count > 1 ? tx(lang, 'experts', 'experts', 'experts', 'wataalamu') : tx(lang, 'expert', 'expert', 'expert', 'mtaalamu')}
                  </span>
                </div>
                <div className="w-full">
                  <div className="text-xs sm:text-sm font-black text-[#071A3E] dark:text-white leading-snug line-clamp-2">
                    <span className="text-[#00C2A8] mr-1">{orderLabel}.</span>
                    {cleanName}
                  </div>
                  <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                    {(Array.isArray(dept.services) ? dept.services : []).length} {tx(lang, 'services', 'misala', 'services', 'huduma')}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* CLIC 1 -> BANDE QUI MONTE EN BAS AVEC LISTE DES SERVICES + BOUTON VOIR TOUS LES EXPERTS */}
      {bandDept && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs pt-safe">
          <div
            className="absolute inset-0"
            onClick={() => setBandDeptId(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-3xl bg-white dark:bg-slate-900 rounded-t-3xl border-t-4 border-[#00C2A8] shadow-2xl p-5 pb-safe sm:p-6 max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-[82vh] flex flex-col gap-4 overflow-y-auto overscroll-contain animate-in slide-in-from-bottom duration-200">
            <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto -mt-2 shrink-0" />
            <div className="flex items-start justify-between gap-3 shrink-0">
              <div>
                <p className="text-[11px] font-black text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Étape 2 · Choisis ton service (accès direct sans carte)', 'Etape 2 · Pona mosala (mbala moko)', 'Step 2 · Pick a service (instant experts)', 'Hatua 2 · Chagua huduma')}
                </p>
                <h3 className="font-display font-black text-lg sm:text-xl text-[#071A3E] dark:text-white">
                  {String(bandDept.order || 0).padStart(2, '0')}. {cleanBandDeptName}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {getLocalizedDeptDesc(bandDept, lang)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBandDeptId(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0"
                aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedDeptId(bandDept.id);
                setSelectedService('__ALL__');
                setBandDeptId(null);
              }}
              className="w-full shrink-0 px-4 py-3.5 rounded-2xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-sm flex items-center justify-between gap-2 shadow-sm"
            >
              <span className="text-left">
                {tx(lang, 'Voir tous les experts', 'Tala ba experts nyonso', 'View all experts', 'Ona wataalamu wote')} — {cleanBandDeptName}
              </span>
              <span className="px-2.5 py-0.5 rounded-lg bg-[#071A3E] text-[#FFC107] text-xs font-black shrink-0">
                {countByDept.get(bandDept.id) || 0}
              </span>
            </button>

            <div className="overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-2.5 pr-1">
              {(Array.isArray(bandDept.services) ? bandDept.services : []).map((srv) => (
                <button
                  key={srv}
                  type="button"
                  onClick={() => {
                    setSelectedDeptId(bandDept.id);
                    setSelectedService(srv);
                    setAutreOpen(false);
                    setBandDeptId(null);
                  }}
                  className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#071A3E] dark:hover:border-[#FFC107] text-left font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between transition-colors"
                >
                  <span className="truncate">{getLocalizedService(srv, lang)}</span>
                  <span className="text-xs font-black text-[#00C2A8] shrink-0 ml-2">→</span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => setAutreOpen((prev) => !prev)}
                className={`px-4 py-3 rounded-xl border text-left font-black text-sm flex items-center justify-between transition-colors ${
                  autreOpen
                    ? 'bg-[#FFC107] text-[#071A3E] border-[#071A3E]'
                    : 'bg-amber-50 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100'
                }`}
              >
                <span className="truncate">{tx(lang, '+ AUTRE (Préciser)', '+ MOSUSU (Limbola)', '+ OTHER (Specify)', '+ NYINGINE (Bainisha)')}</span>
                <span className="text-xs font-black shrink-0 ml-2">→</span>
              </button>
            </div>
            {autreOpen && (
              <div className="shrink-0 pt-2 border-t border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={autreCustomText}
                  onChange={(e) => setAutreCustomText(e.target.value)}
                  placeholder={tx(lang, `Précisez un autre métier dans ${cleanBandDeptName}...`, `Limbola mosala mosusu na ${cleanBandDeptName}...`, `Specify another trade in ${cleanBandDeptName}...`, `Bainisha kazi nyingine katika ${cleanBandDeptName}...`)}
                  className="flex-1 h-10 px-3 rounded-xl border border-amber-300 bg-white dark:bg-slate-800 text-xs dark:text-white"
                />
                <button
                  type="button"
                  onClick={() => {
                    const q = autreCustomText.trim();
                    if (!q) return;
                    setSelectedDeptId(bandDept.id);
                    setSelectedService(q);
                    setAutreOpen(false);
                    setBandDeptId(null);
                  }}
                  className="h-10 px-4 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black whitespace-nowrap"
                >
                  {tx(lang, 'Trouver cet expert', 'Zwa expert oyo', 'Find this expert', 'Pata mtaalamu huyu')}
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
