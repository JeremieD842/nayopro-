import React, { useEffect, useState } from 'react';
import { Globe, Check, ChevronRight, Search, Sparkles } from 'lucide-react';
import { useCountryLanguage } from '../lib/countryLanguageContext.tsx';
import { WORLD_COUNTRIES } from '../data/worldCountries.ts';
import { useLanguage } from '../lib/i18n.tsx';
import {
  LANGUES_ENTREE,
  choisirLangueEntree,
  type LangueEntreeOption,
} from '../lib/languesConfig.ts';

export const CountryLanguageEntryModal: React.FC = () => {
  const { entryCompleted, completeEntry, detectedCountryCode } = useCountryLanguage();
  const { setLang } = useLanguage();
  const [step, setStep] = useState<1 | 2>(1);
  const [selectedOption, setSelectedOption] = useState<LangueEntreeOption>(() => {
    try {
      const saved =
        typeof window !== 'undefined' ? window.localStorage.getItem('langue_entree') : null;
      return LANGUES_ENTREE.find((item) => item.code === saved) || LANGUES_ENTREE[0];
    } catch {
      return LANGUES_ENTREE[0];
    }
  });
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(detectedCountryCode || 'CD');
  const [hasManuallyPickedCountry, setHasManuallyPickedCountry] = useState<boolean>(false);
  const [countrySearch, setCountrySearch] = useState<string>('');

  useEffect(() => {
    if (detectedCountryCode && !hasManuallyPickedCountry) {
      setSelectedCountryCode(detectedCountryCode.toUpperCase());
    }
  }, [detectedCountryCode, hasManuallyPickedCountry]);

  if (entryCompleted) return null;

  const isEn = selectedOption.code === 'en';

  const filteredCountries = WORLD_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
      c.dialCode.toLowerCase().includes(countrySearch.toLowerCase()) ||
      c.code.toLowerCase().includes(countrySearch.toLowerCase())
  );

  const handleChooseEntryLanguage = (option: LangueEntreeOption) => {
    const chosen = choisirLangueEntree(option.code);
    setSelectedOption(chosen);
    // Traduit immédiatement tout le site, même avant la connexion
    setLang(chosen.appLang);
    setStep(2);
  };

  const handleEnterPlatform = () => {
    const chosen = choisirLangueEntree(selectedOption.code);
    setLang(chosen.appLang);
    completeEntry(selectedCountryCode, chosen.siteLang);
  };

  return (
    <div
      data-allow-view-only="true"
      className="fixed inset-0 z-[100] bg-[#071A3E]/80 backdrop-blur-md flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 sm:p-8 space-y-6 overflow-hidden relative my-auto">
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-[#1490A8] via-[#FFC107] to-[#00C2A8]" />

        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#071A3E] text-[#FFC107] shadow-lg mb-1">
            <Globe className="w-7 h-7" />
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-[#071A3E] dark:text-white">
            nayo.<span className="text-[#1490A8]">PRO</span> — {isEn ? 'Welcome' : 'Bienvenue'}
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
            {isEn ? "L'expertise sans frontières" : "L'expertise sans frontières"}
          </p>
        </div>

        {/* ÉTAPES */}
        <div className="flex items-center justify-center gap-3 py-2 border-y border-slate-100 dark:border-slate-800">
          <div className={`flex items-center gap-1.5 text-xs font-bold ${step >= 1 ? 'text-[#1490A8]' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${step >= 1 ? 'bg-[#1490A8] text-white' : 'bg-slate-200 text-slate-600'}`}>1</span>
            <span>{isEn ? 'Language' : 'Langue'}</span>
          </div>
          <span className="text-slate-300">›</span>
          <div className={`flex items-center gap-1.5 text-xs font-bold ${step >= 2 ? 'text-[#1490A8]' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${step >= 2 ? 'bg-[#1490A8] text-white' : 'bg-slate-200 text-slate-600'}`}>2</span>
            <span>{isEn ? 'Country' : 'Pays'}</span>
          </div>
        </div>

        {/* ÉTAPE 1 : GRAND CHOIX (8 LANGUES) */}
        {step === 1 && (
          <div className="space-y-4">
            <h3 className="font-display font-black text-base sm:text-lg text-slate-800 dark:text-slate-100 text-center">
              {isEn
                ? 'Choose your language before entering'
                : "Choisis ta langue avant d'entrer"}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {LANGUES_ENTREE.map((item, idx) => {
                const active = selectedOption.code === item.code;
                return (
                  <button
                    key={item.code}
                    id={idx === 0 ? 'btn-choisir-langue-entree' : undefined}
                    type="button"
                    onClick={() => handleChooseEntryLanguage(item)}
                    className={`p-3.5 rounded-2xl border-2 flex flex-col items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      active
                        ? 'border-[#1490A8] bg-[#1490A8]/10 text-[#071A3E] dark:text-white font-black shadow-md'
                        : 'border-slate-200 dark:border-slate-800 hover:border-[#1490A8]/60 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold'
                    }`}
                  >
                    <span className="text-2xl">{item.flag}</span>
                    <span className="text-xs sm:text-sm leading-tight">{item.nom}</span>
                  </button>
                );
              })}
            </div>
            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              {isEn
                ? 'Inside the platform, 2 languages are available: French and English.'
                : 'Dans la plateforme, seules 2 langues sont disponibles : Français et Anglais.'}
            </p>
          </div>
        )}

        {/* ÉTAPE 2 : PAYS & ENTRÉE */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="text-center space-y-1">
              <h3 className="font-display font-black text-base sm:text-lg text-slate-800 dark:text-slate-100 text-center">
                {isEn ? 'Choose your country' : 'Choisis ton pays'}
              </h3>
              <p className="text-xs font-bold text-[#1490A8]">
                {selectedOption.flag} {selectedOption.nom}
                {detectedCountryCode
                  ? ` · ${WORLD_COUNTRIES.find((c) => c.code === detectedCountryCode.toUpperCase())?.flag || ''} ${WORLD_COUNTRIES.find((c) => c.code === detectedCountryCode.toUpperCase())?.name || detectedCountryCode.toUpperCase()}`
                  : ''}
              </p>
            </div>
            <div className="relative">
              <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder={
                  isEn
                    ? 'Search a country (DRC, Cameroon, France, USA...)'
                    : 'Rechercher un pays (RDC, Cameroun, France, USA...)'
                }
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1490A8]"
              />
            </div>
            <div className="max-h-56 overflow-y-auto space-y-1.5 pr-1 no-scrollbar">
              {filteredCountries.map((c) => {
                const active = selectedCountryCode === c.code;
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      setHasManuallyPickedCountry(true);
                      setSelectedCountryCode(c.code);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-left transition-all cursor-pointer ${
                      active
                        ? 'bg-[#071A3E] text-[#FFC107] font-black shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{c.flag}</span>
                      <div>
                        <span className="text-sm font-bold">{c.name}</span>
                        <span className="block text-[11px] opacity-80 font-mono">{c.dialCode}</span>
                      </div>
                    </div>
                    {active && <Check className="w-5 h-5 text-[#FFC107]" />}
                  </button>
                );
              })}
            </div>
            <div className="flex justify-between items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold cursor-pointer"
              >
                ← {isEn ? 'Back' : 'Retour'}
              </button>
              <button
                type="button"
                onClick={handleEnterPlatform}
                className="px-7 py-3 rounded-xl bg-gradient-to-r from-[#071A3E] to-[#1490A8] text-[#FFC107] font-display font-black text-sm shadow-xl hover:opacity-95 transition-all flex items-center gap-2 cursor-pointer"
              >
                <Sparkles className="w-4 h-4 text-[#FFC107]" />
                <span>{isEn ? 'ENTER NAYOpro' : 'ENTRER SUR NAYOpro'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
