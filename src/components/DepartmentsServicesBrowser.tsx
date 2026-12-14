import React, { useMemo, useState } from 'react';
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
  MessageCircle,
  X,
} from 'lucide-react';
import type { DepartmentItem, ExpertProfile } from '../types.ts';
import { BRAND_INFO, isExpertVerifiedStrict } from '../data/kinshasaData.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { useCurrency } from '../lib/currency.tsx';
import { getContactGoUrl } from '../lib/api.ts';
import { scrollToTargetId } from '../lib/scrollFocus.ts';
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

  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(initialDepartmentId);
  const [selectedService, setSelectedService] = useState<string | null>(null);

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
    if (!selectedDept) return [];
    const inDept = activeProviders.filter((p) => p.departmentId === selectedDept.id);
    if (!selectedService || selectedService === '__ALL__') {
      return inDept;
    }

    // Recherche dans TOUS les prestataires actifs de Kinshasa (priorité au département choisi, puis autres départements)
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
          {(selectedDept || selectedService) && (
            <button
              type="button"
              onClick={() => {
                if (selectedService) {
                  setSelectedService(null);
                  scrollToTargetId('dept-services');
                } else {
                  setSelectedDeptId(null);
                  scrollToTargetId('depts');
                }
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
                : selectedDept
                  ? cleanSelectedDeptName
                  : t.deptsAndServicesTitle}
            </h2>
            <p className="text-xs text-slate-300 truncate">
              {modeLabel && !selectedDept
                ? modeLabel
                : selectedDept && !selectedService
                  ? t.chooseServiceTitle
                  : selectedService
                    ? `${filteredProviders.length} ${tx(lang, 'prestataire(s) disponibles', 'bato ya mosala bazali', 'provider(s) available', 'mtaalamu/wataalamu wanapatikana')}`
                    : t.chooseDeptTitle}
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

      {/* ÉTAPE 1 : GRILLE 2x2 DES 20 DÉPARTEMENTS & SERVICES */}
      {!selectedDept && (
        <div className="grid grid-cols-2 gap-3">
          {sortedDepartments.map((dept) => {
            const Icon = getDeptIcon(dept.iconKey);
            const count = countByDept.get(dept.id) || 0;
            const cleanName = getLocalizedDeptName(dept, lang).replace(/^\d+\.\s*/, '');
            return (
              <button
                key={dept.id}
                type="button"
                onClick={() => {
                  setSelectedDeptId(dept.id);
                  setSelectedService(null);
                  scrollToTargetId('dept-services');
                }}
                className="flex flex-col items-start justify-between gap-2 p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#00C2A8] hover:shadow-md transition-all text-left"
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

      {/* ÉTAPE 2 : LISTE DES SERVICES DU DÉPARTEMENT SÉLECTIONNÉ */}
      {selectedDept && !selectedService && (
        <div id="dept-services" className="space-y-3 scroll-mt-24">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4">
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mb-3">
              {getLocalizedDeptDesc(selectedDept, lang)}
            </p>
            <button
              type="button"
              onClick={() => {
                setSelectedService('__ALL__');
                scrollToTargetId('service-providers');
              }}
              className="w-full mb-3 px-4 py-3 rounded-xl bg-[#00C2A8] hover:bg-emerald-500 text-[#071A3E] font-black text-sm flex items-center justify-between gap-2"
            >
              <span className="text-left">
                {tx(lang, 'Voir tous les experts', 'Tala ba experts nyonso', 'View all experts', 'Ona wataalamu wote')} — {cleanSelectedDeptName}
              </span>
              <span className="shrink-0">({countByDept.get(selectedDept.id) || 0})</span>
            </button>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(Array.isArray(selectedDept.services) ? selectedDept.services : []).map((srv) => (
                <button
                  key={srv}
                  type="button"
                  onClick={() => {
                    setSelectedService(srv);
                    scrollToTargetId('service-providers');
                  }}
                  className="px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#071A3E] dark:hover:border-[#FFC107] text-left font-bold text-sm text-slate-900 dark:text-white flex items-center justify-between"
                >
                  <span className="truncate">{getLocalizedService(srv, lang)}</span>
                  <span className="text-xs font-black text-[#00C2A8] shrink-0 ml-2">→</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ÉTAPE 3 : EXPERTS DISPONIBLES POUR LE SERVICE SÉLECTIONNÉ */}
      {selectedDept && selectedService && (
        <div id="service-providers" className="space-y-3 scroll-mt-24">
          {filteredProviders.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border-2 border-[#FFC107] rounded-2xl p-6 text-center space-y-4 shadow-sm">
              <p className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white leading-relaxed">
                {tx(
                  lang,
                  'Aucun prestataire pour ce service à Kinshasa pour le moment - Appeler NAYOPRO +243 821 338 794',
                  'Moto ya mosala mpo na service oyo azali nanu te na Kinshasa sikoyo - Bengisa NAYOPRO +243 821 338 794',
                  'No provider for this service in Kinshasa at the moment - Call NAYOPRO +243 821 338 794',
                  'Hakuna mtaalamu wa huduma hii Kinshasa kwa sasa - Piga Simu NAYOPRO +243 821 338 794'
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
            filteredProviders.map((exp) => {
              const isVerified = isExpertVerifiedStrict(exp);
              const isBusy = exp.availability === 'Occupé';
              const photo = exp.avatarDataUrl || exp.photoUrl;
              const expDept = sortedDepartments.find((d) => d.id === exp.departmentId);
              const deptName = expDept
                ? getLocalizedDeptName(expDept, lang).replace(/^\d+\.\s*/, '')
                : cleanSelectedDeptName;

              return (
                <div
                  key={exp.id}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row gap-3.5"
                >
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

                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3
                        onClick={() => onSelectProvider?.(exp)}
                        className="text-base font-black text-[#071A3E] dark:text-white cursor-pointer hover:underline truncate"
                      >
                        {exp.name || 'Expert NAYOPRO'}
                      </h3>
                      {exp.matricule && (
                        <span className="text-[11px] font-mono-num font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {exp.matricule}
                        </span>
                      )}
                      {isVerified && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 text-[11px] font-black">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {t.verifiedBadgeLabel}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-black ${
                          isBusy
                            ? 'bg-red-100 dark:bg-red-950 text-red-700 dark:text-red-300'
                            : 'bg-[#FFC107]/30 text-[#071A3E] dark:text-amber-300'
                        }`}
                      >
                        {isBusy ? t.busyBadgeLabel : t.availableBadgeLabel}
                      </span>
                    </div>

                    <div className="text-xs font-extrabold text-[#00C2A8]">
                      {getLocalizedService(exp.profession || 'Prestataire', lang)} · {deptName}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                      <span className="inline-flex items-center gap-1 font-bold text-amber-500">
                        <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                        {Number(exp.rating || 0) > 0 ? Number(exp.rating).toFixed(1) : '5.0'} ({Number(exp.reviewCount) || 0})
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-slate-400" />
                        {exp.commune}
                        {exp.quartier ? ` · ${exp.quartier}` : ''}
                      </span>
                      {exp.phone && (
                        <span className="inline-flex items-center gap-1 font-mono-num font-bold text-[#071A3E] dark:text-slate-200">
                          <Phone className="w-3 h-3 text-[#00C2A8]" />
                          {exp.phone}
                        </span>
                      )}
                      <span className="font-black text-[#071A3E] dark:text-white">
                        {exp.priceCdf ? formatPrimary(exp.priceCdf) : exp.priceLabel}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1.5">
                      {isBusy ? (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-black cursor-not-allowed"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          {t.busyBadgeLabel}
                        </button>
                      ) : (
                        <a
                          href={getContactGoUrl('provider', exp.id, 'tel', undefined, 'depts_services')}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-black"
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
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-500 text-[#071A3E] text-xs font-black"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {t.whatsappBtn}
                      </a>
                      {onSelectProvider && (
                        <button
                          type="button"
                          onClick={() => onSelectProvider(exp)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                        >
                          {tx(lang, 'Profil', 'Profil', 'Profile', 'Wasifu')}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

