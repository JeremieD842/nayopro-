import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Crown,
  DollarSign,
  Lock,
  Percent,
  RefreshCw,
  Save,
  Search,
  Sliders,
  Sparkles,
  Type,
  AlertTriangle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  broadcastCielOuvertSchedule,
  formatKinshasaClockTime,
  subscribeCielOuvertOnline,
} from '../lib/cielOuvertSync.ts';
import {
  DEFAULT_EXCHANGE_RATES,
  WORLD_CURRENCIES,
  useCurrency,
} from '../lib/currency.tsx';
import type {
  CielOuvertFormulaId,
  CielOuvertFormulaLimits,
  CielOuvertScheduleConfig,
} from '../types.ts';

const FORMULA_IDS: CielOuvertFormulaId[] = ['2H', '6H', '10H', '24H'];

const DEFAULT_PRICES: Record<CielOuvertFormulaId, number> = {
  '2H': 5,
  '6H': 12,
  '10H': 20,
  '24H': 35,
};

const DEFAULT_LIMITS: Record<CielOuvertFormulaId, CielOuvertFormulaLimits> = {
  '2H': { maxPhotos: 5, maxVideos: 1, maxLiveMinutes: 120 },
  '6H': { maxPhotos: 15, maxVideos: 3, maxLiveMinutes: 360 },
  '10H': { maxPhotos: 25, maxVideos: 6, maxLiveMinutes: 600 },
  '24H': { maxPhotos: 40, maxVideos: 10, maxLiveMinutes: 1440 },
};

const QUICK_CURRENCIES = ['USD', 'EUR', 'CDF', 'XAF', 'XOF', 'BRL'];

interface BossCielOuvertEditorProps {
  onSaved?: (schedule: CielOuvertScheduleConfig) => void;
  defaultExpanded?: boolean;
  compactHeader?: boolean;
}

function getRateToCdf(code: string, usdToCdf: number, eurToCdf: number): number {
  const c = String(code || 'USD').trim().toUpperCase();
  if (c === 'CDF') return 1;
  if (c === 'USD') return usdToCdf;
  if (c === 'EUR') return eurToCdf;
  return WORLD_CURRENCIES.find((w) => w.code.toUpperCase() === c)?.defaultRateToCdf || usdToCdf;
}

export const BossCielOuvertEditor: React.FC<BossCielOuvertEditorProps> = ({
  onSaved,
  defaultExpanded = true,
  compactHeader = false,
}) => {
  const { rates } = useCurrency();
  const [serverUsdToCdf, setServerUsdToCdf] = useState<number>(
    () => rates?.usdToCdf || DEFAULT_EXCHANGE_RATES.usdToCdf
  );
  const usdToCdf = serverUsdToCdf || rates?.usdToCdf || DEFAULT_EXCHANGE_RATES.usdToCdf;
  const eurToCdf = rates?.eurToCdf || DEFAULT_EXCHANGE_RATES.eurToCdf;

  const [expanded, setExpanded] = useState(defaultExpanded);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [currencySearch, setCurrencySearch] = useState('');

  // Editable Boss states
  const [mode, setMode] = useState<'PROGRAMME' | 'OUVERT' | 'FERME'>('FERME');
  const [enabled, setEnabled] = useState(false);
  const [dailyStartTime, setDailyStartTime] = useState('08:00');
  const [dailyEndTime, setDailyEndTime] = useState('22:00');
  const [startDateIso, setStartDateIso] = useState(() => new Date().toISOString().slice(0, 10));
  const [durationDays, setDurationDays] = useState(7);
  const [priceCurrency, setPriceCurrency] = useState('USD');
  const [prices, setPrices] = useState<Record<CielOuvertFormulaId, string>>({
    '2H': '5',
    '6H': '12',
    '10H': '20',
    '24H': '35',
  });
  const [limits, setLimits] = useState<Record<CielOuvertFormulaId, CielOuvertFormulaLimits>>({
    ...DEFAULT_LIMITS,
  });
  const [title, setTitle] = useState('Grand Marché Ciel Ouvert NAYOpro');
  const [subtitle, setSubtitle] = useState('Ventes en direct TikTok-Live, stock automatique & factures certifiées');
  const [bannerText, setBannerText] = useState('MARCHÉ CIEL OUVERT - EN DIRECT');
  const [commissionPercent, setCommissionPercent] = useState('0');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState<string | null>(null);

  const lastSyncedUpdatedAtRef = useRef<string | null>(null);

  const hydrateFromSchedule = (s: CielOuvertScheduleConfig) => {
    setEnabled(Boolean(s.enabled));
    setMode(s.mode || 'FERME');
    setDailyStartTime(s.dailyStartTime || '08:00');
    setDailyEndTime(s.dailyEndTime || '22:00');
    setStartDateIso(s.startDateIso || new Date().toISOString().slice(0, 10));
    setDurationDays(Number(s.durationDays) || 7);
    const cur = (s.priceCurrency || 'USD').toUpperCase();
    setPriceCurrency(cur);
    const srcPrices = s.formulaPrices || s.formulaPricesUsd || DEFAULT_PRICES;
    setPrices({
      '2H': String(srcPrices['2H'] ?? DEFAULT_PRICES['2H']),
      '6H': String(srcPrices['6H'] ?? DEFAULT_PRICES['6H']),
      '10H': String(srcPrices['10H'] ?? DEFAULT_PRICES['10H']),
      '24H': String(srcPrices['24H'] ?? DEFAULT_PRICES['24H']),
    });
    const srcLimits = s.formulaLimits || DEFAULT_LIMITS;
    const globalBanner = s.bannerText || 'MARCHÉ CIEL OUVERT - EN DIRECT';
    const hydrateLimit = (id: CielOuvertFormulaId): CielOuvertFormulaLimits => {
      const l = srcLimits[id] || DEFAULT_LIMITS[id];
      const maxLiveMinutes = Number.isFinite(Number(l.maxLiveMinutes)) ? Number(l.maxLiveMinutes) : DEFAULT_LIMITS[id].maxLiveMinutes;
      return {
        maxPhotos: l.maxPhotos ?? DEFAULT_LIMITS[id].maxPhotos,
        maxVideos: l.maxVideos ?? DEFAULT_LIMITS[id].maxVideos,
        maxLiveMinutes,
        liveAllowed: l.liveAllowed !== undefined ? Boolean(l.liveAllowed) && maxLiveMinutes > 0 : maxLiveMinutes > 0,
        bannerIncluded: l.bannerIncluded !== undefined ? Boolean(l.bannerIncluded) : globalBanner.trim().length > 0,
        bannerLabel: l.bannerLabel ?? '',
        commissionPercent: l.commissionPercent,
      };
    };
    setLimits({
      '2H': hydrateLimit('2H'),
      '6H': hydrateLimit('6H'),
      '10H': hydrateLimit('10H'),
      '24H': hydrateLimit('24H'),
    });
    setTitle(s.title || 'Grand Marché Ciel Ouvert NAYOpro');
    setSubtitle(s.subtitle || 'Ventes en direct TikTok-Live, stock automatique & factures certifiées');
    setBannerText(globalBanner);
    setCommissionPercent(String(s.commissionPercent ?? 0));
    lastSyncedUpdatedAtRef.current = s.updatedAt || null;
    if (s.updatedAt) {
      setLastUpdatedLabel(new Date(s.updatedAt).toLocaleString('fr-FR'));
    }
  };

  useEffect(() => {
    let active = true;
    const applyIfNewer = (schedule: CielOuvertScheduleConfig) => {
      if (!active) return;
      if (lastSyncedUpdatedAtRef.current && schedule.updatedAt === lastSyncedUpdatedAtRef.current) {
        return;
      }
      hydrateFromSchedule(schedule);
      setLoading(false);
    };
    const unsubRealtime = subscribeCielOuvertOnline(({ schedule }) => {
      applyIfNewer(schedule);
    });
    api
      .getCielOuvertState()
      .then((res) => {
        if (active) {
          if (res?.usdToCdf) setServerUsdToCdf(res.usdToCdf);
          if (res?.schedule) applyIfNewer(res.schedule);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      unsubRealtime();
    };
  }, []);

  const currentCurrencyMeta = useMemo(
    () => WORLD_CURRENCIES.find((c) => c.code.toUpperCase() === priceCurrency.toUpperCase()),
    [priceCurrency]
  );

  const filteredCurrencies = useMemo(() => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return WORLD_CURRENCIES.slice(0, 60);
    return WORLD_CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.name.toLowerCase().includes(q) ||
        c.country.toLowerCase().includes(q)
    );
  }, [currencySearch]);

  const computePreview = (rawValue: string) => {
    const val = Math.max(0, Number(rawValue) || 0);
    const rateToCdf = getRateToCdf(priceCurrency, usdToCdf, eurToCdf);
    const cdf = Math.round(val * rateToCdf);
    const usd = Math.round((cdf / usdToCdf) * 100) / 100;
    return { cdf, usd };
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSuccessMsg(null);
    setErrorMsg(null);
    try {
      const parsedPrices: Record<CielOuvertFormulaId, number> = {
        '2H': Math.max(0.01, Number(prices['2H']) || DEFAULT_PRICES['2H']),
        '6H': Math.max(0.01, Number(prices['6H']) || DEFAULT_PRICES['6H']),
        '10H': Math.max(0.01, Number(prices['10H']) || DEFAULT_PRICES['10H']),
        '24H': Math.max(0.01, Number(prices['24H']) || DEFAULT_PRICES['24H']),
      };
      const parsedComm = Math.max(0, Math.min(50, Number(commissionPercent) || 0));
      const effectiveEnabled = mode !== 'FERME' && enabled;
      const res = await api.adminUpdateCielOuvertSchedule({
        enabled: effectiveEnabled,
        mode: effectiveEnabled ? mode : 'FERME',
        dailyStartTime,
        dailyEndTime,
        startDateIso,
        durationDays: Math.max(1, Math.min(30, Number(durationDays) || 1)),
        priceCurrency,
        formulaPrices: parsedPrices,
        formulaLimits: limits,
        title: title.trim() || 'Grand Marché Ciel Ouvert NAYOpro',
        subtitle: subtitle.trim(),
        bannerText: bannerText.trim() || 'MARCHÉ CIEL OUVERT - EN DIRECT',
        commissionPercent: parsedComm,
      });
      if (!res?.firestoreConfirmed || !res?.schedule) {
        throw new Error(
          'Enregistrement Firestore non confirmé. Les modifications n’ont pas été appliquées.'
        );
      }
      hydrateFromSchedule(res.schedule);
      broadcastCielOuvertSchedule(res.schedule, res.marketWindow);
      onSaved?.(res.schedule);
      const timeStr = formatKinshasaClockTime(
        res.confirmedAtIso ? Date.parse(res.confirmedAtIso) : Date.now()
      );
      setSuccessMsg(
        `Enregistré pour tout le monde - ${timeStr} (Kinshasa) ! Nouveaux prix (${priceCurrency} : ${parsedPrices['2H']} / ${parsedPrices['6H']} / ${parsedPrices['10H']} / ${parsedPrices['24H']} · taux 1 USD = ${usdToCdf.toLocaleString('fr-FR')} FC), mode (${res.schedule.mode}), heures (${dailyStartTime} → ${dailyEndTime} Kinshasa), limites, bandeaux et commission (${parsedComm}%) confirmés dans Firestore.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde Firestore.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section
      aria-label="MODIFIER MARCHÉ CIEL OUVERT"
      className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-[#071A3E] shadow-lg overflow-hidden"
    >
      {/* En-tête bien visible */}
      <div className="bg-gradient-to-r from-[#071A3E] via-[#0D2B62] to-[#071A3E] text-white px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#FFC107] text-[#071A3E] flex items-center justify-center shrink-0 shadow">
            <Sliders className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className={`font-display font-black tracking-tight ${compactHeader ? 'text-base' : 'text-lg sm:text-xl'}`}>
                MODIFIER MARCHÉ CIEL OUVERT
              </h2>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-white/15 text-[#FFC107] text-[10px] font-black uppercase">
                <Lock className="w-3 h-3" /> Boss uniquement
              </span>
            </div>
            <p className="text-xs text-slate-200 mt-0.5">
              Prix des 4 formules (2H / 6H / 10H / 24H) · Toutes monnaies · Heures · Limites photos/vidéos/live · Bandeau · Commission
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black shrink-0"
        >
          {expanded ? 'Réduire le panneau' : 'Ouvrir & Modifier'}
        </button>
      </div>

      {expanded && (
        <form onSubmit={handleSave} className="p-4 sm:p-6 space-y-6">
          {loading && (
            <div className="text-xs font-bold text-slate-500 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" /> Chargement de la configuration actuelle...
            </div>
          )}

          {successMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border-2 border-emerald-400 text-emerald-950 text-xs sm:text-sm font-bold flex items-start gap-2.5">
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-red-50 border-2 border-red-400 text-red-900 text-xs sm:text-sm font-bold flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* 1. PRIX DES 4 FORMULES + MONNAIE */}
          <div className="rounded-2xl border border-amber-300 bg-amber-50/60 dark:bg-slate-800/70 p-4 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white flex items-center gap-2">
                <DollarSign className="w-4 h-4 text-amber-600" />
                1. Modifier les prix des 4 formules (2H, 6H, 10H, 24H)
              </h3>
              <span className="text-[11px] font-bold text-amber-900 dark:text-amber-300">
                Monnaie : {priceCurrency} ({currentCurrencyMeta?.symbol || priceCurrency}) · Taux officiel : 1 USD = {usdToCdf.toLocaleString('fr-FR')} FC
              </span>
            </div>

            {/* Boutons rapides + recherche 130+ monnaies */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {QUICK_CURRENCIES.map((code) => {
                  const active = priceCurrency === code;
                  return (
                    <button
                      key={code}
                      type="button"
                      onClick={() => setPriceCurrency(code)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-black border transition-colors ${
                        active
                          ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                          : 'bg-white text-slate-700 border-slate-300 hover:border-[#071A3E]'
                      }`}
                    >
                      {code}
                    </button>
                  );
                })}
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={currencySearch}
                    onChange={(e) => setCurrencySearch(e.target.value)}
                    placeholder="Rechercher pays ou code monnaie (ex: GBP, BRL, CFA)..."
                    className="w-full h-9 pl-8 pr-3 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-900 focus:border-[#00C2A8] focus:outline-none"
                  />
                </div>
                <select
                  aria-label="Choisir la monnaie des formules"
                  value={priceCurrency}
                  onChange={(e) => setPriceCurrency(e.target.value)}
                  className="h-9 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-black text-[#071A3E]"
                >
                  {filteredCurrencies.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.code} ({c.symbol}) — {c.name}
                    </option>
                  ))}
                  {!filteredCurrencies.some((c) => c.code === priceCurrency) && (
                    <option value={priceCurrency}>{priceCurrency}</option>
                  )}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {FORMULA_IDS.map((id) => {
                const prev = computePreview(prices[id]);
                return (
                  <label
                    key={id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-slate-700 p-3.5 space-y-1.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded-lg bg-[#071A3E] text-[#FFC107] text-xs font-black">
                        Formule {id}
                      </span>
                      <span className="text-[11px] font-bold text-slate-500">
                        {currentCurrencyMeta?.symbol || priceCurrency}
                      </span>
                    </div>
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      value={prices[id]}
                      onChange={(e) => setPrices((p) => ({ ...p, [id]: e.target.value }))}
                      className="w-full h-11 rounded-xl border-2 border-slate-300 focus:border-[#00C2A8] focus:outline-none px-3 text-base font-black text-[#071A3E]"
                    />
                    <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      ≈ {prev.usd} $ · {prev.cdf.toLocaleString('fr-FR')} FC
                    </p>
                  </label>
                );
              })}
            </div>
          </div>

          {/* 2. HEURES & PROGRAMMATION AUTOMATIQUE */}
          <div className="rounded-2xl border border-cyan-300 bg-cyan-50/50 dark:bg-slate-800/70 p-4 space-y-3">
            <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-cyan-700" />
              2. Modifier les heures d’ouverture & fermeture (Kinshasa UTC+1)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
                <span>Mode</span>
                <select
                  value={mode}
                  onChange={(e) => {
                    const nextMode = e.target.value as 'PROGRAMME' | 'OUVERT' | 'FERME';
                    setMode(nextMode);
                    setEnabled(nextMode !== 'FERME');
                  }}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-[#071A3E]"
                >
                  <option value="PROGRAMME">PROGRAMME (Automatique)</option>
                  <option value="OUVERT">OUVERT (Forcé)</option>
                  <option value="FERME">FERME (Désactivé)</option>
                </select>
              </label>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
                <span>Heure d’ouverture</span>
                <input
                  type="time"
                  value={dailyStartTime}
                  onChange={(e) => setDailyStartTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-black text-[#071A3E]"
                />
              </label>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
                <span>Heure de fermeture</span>
                <input
                  type="time"
                  value={dailyEndTime}
                  onChange={(e) => setDailyEndTime(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-black text-[#071A3E]"
                />
              </label>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
                <span>Date de début</span>
                <input
                  type="date"
                  value={startDateIso}
                  onChange={(e) => setStartDateIso(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-bold text-[#071A3E]"
                />
              </label>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
                <span>Durée (jours)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={durationDays}
                  onChange={(e) => setDurationDays(Number(e.target.value) || 1)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-black text-[#071A3E]"
                />
              </label>
            </div>
          </div>

          {/* 3. LIMITES, LIVE, BANDEAU & COMMISSION PAR FORMULE */}
          <div className="rounded-2xl border border-slate-300 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-3">
            <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#00C2A8]" />
              3. Limites par formule (photos, vidéos, droit &amp; durée live, bandeau, commission)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {FORMULA_IDS.map((id) => {
                const lim = limits[id] || DEFAULT_LIMITS[id];
                const isLiveAllowed = lim.liveAllowed !== undefined ? Boolean(lim.liveAllowed) : lim.maxLiveMinutes > 0;
                const hoursHint = Math.round((lim.maxLiveMinutes / 60) * 10) / 10;
                const isBannerIncluded = lim.bannerIncluded !== undefined ? Boolean(lim.bannerIncluded) : bannerText.trim().length > 0;
                return (
                  <div
                    key={id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 space-y-2.5"
                  >
                    <p className="font-black text-xs text-[#071A3E] dark:text-white uppercase">
                      Formule {id}
                    </p>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 space-y-1">
                      <span>Max Photos</span>
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={lim.maxPhotos}
                        onChange={(e) =>
                          setLimits((prev) => ({
                            ...prev,
                            [id]: { ...prev[id], maxPhotos: Math.max(1, Number(e.target.value) || 1) },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-black text-[#071A3E]"
                      />
                    </label>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 space-y-1">
                      <span>Max Vidéos</span>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={lim.maxVideos}
                        onChange={(e) =>
                          setLimits((prev) => ({
                            ...prev,
                            [id]: { ...prev[id], maxVideos: Math.max(0, Number(e.target.value) || 0) },
                          }))
                        }
                        className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-black text-[#071A3E]"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 pt-1">
                      <span>Droit au Live</span>
                      <input
                        type="checkbox"
                        checked={isLiveAllowed}
                        onChange={(e) => {
                          const checked = e.target.checked;
                          setLimits((prev) => ({
                            ...prev,
                            [id]: {
                              ...prev[id],
                              liveAllowed: checked,
                              maxLiveMinutes: checked
                                ? Math.max(15, prev[id].maxLiveMinutes || DEFAULT_LIMITS[id].maxLiveMinutes)
                                : 0,
                            },
                          }));
                        }}
                        className="w-4 h-4 accent-[#071A3E]"
                      />
                    </label>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 space-y-1">
                      <span>Durée Live (min) · {isLiveAllowed ? `≈ ${hoursHint}h` : 'Non inclus'}</span>
                      <input
                        type="number"
                        min={0}
                        max={10080}
                        disabled={!isLiveAllowed}
                        value={isLiveAllowed ? lim.maxLiveMinutes : 0}
                        onChange={(e) => {
                          const mins = Math.max(0, Number(e.target.value) || 0);
                          setLimits((prev) => ({
                            ...prev,
                            [id]: { ...prev[id], maxLiveMinutes: mins, liveAllowed: mins > 0 },
                          }));
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-black text-[#071A3E] disabled:bg-slate-100"
                      />
                    </label>
                    <label className="flex items-center justify-between gap-2 text-[11px] font-bold text-slate-700 dark:text-slate-200 pt-1">
                      <span>Bandeau inclus</span>
                      <input
                        type="checkbox"
                        checked={isBannerIncluded}
                        onChange={(e) =>
                          setLimits((prev) => ({
                            ...prev,
                            [id]: { ...prev[id], bannerIncluded: e.target.checked },
                          }))
                        }
                        className="w-4 h-4 accent-[#071A3E]"
                      />
                    </label>
                    {isBannerIncluded && (
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 space-y-1">
                        <span>Libellé bandeau (vide = global)</span>
                        <input
                          type="text"
                          maxLength={120}
                          placeholder={bannerText || 'Bandeau global'}
                          value={lim.bannerLabel || ''}
                          onChange={(e) =>
                            setLimits((prev) => ({
                              ...prev,
                              [id]: { ...prev[id], bannerLabel: e.target.value },
                            }))
                          }
                          className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-[11px] font-bold text-[#071A3E]"
                        />
                      </label>
                    )}
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 space-y-1">
                      <span>Commission % (vide = globale {commissionPercent}%)</span>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step="0.5"
                        placeholder={`${commissionPercent}`}
                        value={lim.commissionPercent !== undefined ? String(lim.commissionPercent) : ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          setLimits((prev) => ({
                            ...prev,
                            [id]: {
                              ...prev[id],
                              commissionPercent: raw === '' ? undefined : Math.max(0, Math.min(50, Number(raw) || 0)),
                            },
                          }));
                        }}
                        className="w-full h-9 rounded-lg border border-slate-300 px-2.5 text-xs font-black text-[#071A3E]"
                      />
                    </label>
                  </div>
                );
              })}
            </div>
          </div>

          {/* 4. TEXTE DU BANDEAU & COMMISSION */}
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50/50 dark:bg-slate-800/70 p-4 space-y-3">
            <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white flex items-center gap-2">
              <Type className="w-4 h-4 text-emerald-700" />
              4. Texte du bandeau & Commission
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1 lg:col-span-2">
                <span>Texte du bandeau d’accueil</span>
                <input
                  type="text"
                  maxLength={120}
                  value={bannerText}
                  onChange={(e) => setBannerText(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#071A3E]"
                />
              </label>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
                <span>Titre page Marché</span>
                <input
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#071A3E]"
                />
              </label>
              <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
                <span className="inline-flex items-center gap-1">
                  <Percent className="w-3.5 h-3.5" /> Commission (%)
                </span>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step="0.5"
                  value={commissionPercent}
                  onChange={(e) => setCommissionPercent(e.target.value)}
                  className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm font-black text-[#071A3E]"
                />
              </label>
            </div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 space-y-1">
              <span>Sous-titre / Description du marché</span>
              <input
                type="text"
                maxLength={240}
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-[#071A3E]"
              />
            </label>
          </div>

          {/* Bouton Enregistrer */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-700">
            <div className="text-[11px] font-bold text-slate-500 flex items-center gap-1.5">
              <Crown className="w-4 h-4 text-[#FFC107]" />
              <span>
                Action sécurisée Boss · Aucune table, aucun membre ni réservation ne sera effacé.
                {lastUpdatedLabel ? ` (Dernière maj : ${lastUpdatedLabel})` : ''}
              </span>
            </div>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] px-7 py-3 rounded-2xl bg-[#071A3E] hover:bg-black text-[#FFC107] font-black text-sm shadow-lg inline-flex items-center justify-center gap-2 transition-transform active:scale-95 disabled:opacity-60"
            >
              {saving ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Enregistrement...</span>
                </>
              ) : (
                <>
                  <Save className="w-4 h-4" />
                  <span>ENREGISTRER LES MODIFICATIONS</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </section>
  );
};
