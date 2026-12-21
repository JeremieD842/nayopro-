import React, { useEffect, useState } from 'react';
import { Globe, Check, ChevronRight, Search, Sparkles } from 'lucide-react';
import { useCountryLanguage, COUNTRIES_DATABASE } from '../lib/countryLanguageContext.tsx';
import { WORLD_COUNTRIES } from '../data/worldCountries.ts';
import type { SiteLanguage } from '../types.ts';
import { SITE_LANGUAGES } from '../lib/i18n.tsx';

export const CountryLanguageEntryModal: React.FC = () => {
  const { entryCompleted, completeEntry, customLanguages, detectedCountryCode } = useCountryLanguage();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [selectedLang, setSelectedLang] = useState<SiteLanguage>('fr');
  const [selectedCountryCode, setSelectedCountryCode] = useState<string>(detectedCountryCode || 'CD');
  const [hasManuallyPickedCountry, setHasManuallyPickedCountry] = useState<boolean>(false);
  const [showAllLangsModal, setShowAllLangsModal] = useState<boolean>(false);
  const [countrySearch, setCountrySearch] = useState<string>('');

  useEffect(() => {
    if (detectedCountryCode && !hasManuallyPickedCountry) {
      setSelectedCountryCode(detectedCountryCode.toUpperCase());
    }
  }, [detectedCountryCode, hasManuallyPickedCountry]);

  if (entryCompleted) return null;

  const currentCountryInfo = COUNTRIES_DATABASE[selectedCountryCode] || {
    code: selectedCountryCode,
    name: WORLD_COUNTRIES.find((c) => c.code === selectedCountryCode)?.name || 'RDC (Congo Kinshasa)',
    flag: WORLD_COUNTRIES.find((c) => c.code === selectedCountryCode)?.flag || '🇨🇩',
    dialCode: WORLD_COUNTRIES.find((c) => c.code === selectedCountryCode)?.dialCode || '+243',
    officialLanguages: ['fr'] as SiteLanguage[],
    nationalLanguages: ['Lingala', 'Swahili', 'Tshiluba', 'Kikongo'],
  };

  const filteredCountries = WORLD_COUNTRIES.filter(
    (c) =>
      c.name.toLowerCase().includes(countrySearch.toLowerCase()) ||
      c.dialCode.toLowerCase().includes(countrySearch.toLowerCase()) ||
      c.code.toLowerCase().includes(countrySearch.toLowerCase())
  );

  return (
    <div
      data-allow-view-only="true"
      className="fixed inset-0 z-50 bg-[#071A3E]/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-xl w-full p-6 sm:p-8 space-y-6 animate-in fade-in zoom-in-95 overflow-hidden relative">
        <div className="absolute top-0 left-0 right-0 h-2 bg-gradient-to-r from-[#1490A8] via-[#FFC107] to-[#00C2A8]" />

        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#071A3E] text-[#FFC107] shadow-lg mb-1">
            <Globe className="w-7 h-7 animate-spin-slow" />
          </div>
          <h2 className="font-display font-black text-2xl sm:text-3xl text-[#071A3E] dark:text-white">
            nayo.<span className="text-[#1490A8]">PRO</span> — Bienvenue / Welcome
          </h2>
          <p className="text-xs sm:text-sm font-semibold text-slate-500 dark:text-slate-400">
            Plateforme mondiale d’expertise, services & marché en direct
          </p>
        </div>

        {/* STEP PROGRESS */}
        <div className="flex items-center justify-center gap-3 py-2 border-y border-slate-100 dark:border-slate-800">
          <div className={`flex items-center gap-1.5 text-xs font-bold ${step >= 1 ? 'text-[#1490A8]' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${step >= 1 ? 'bg-[#1490A8] text-white' : 'bg-slate-200 text-slate-600'}`}>1</span>
            <span>Langue</span>
          </div>
          <span className="text-slate-300">›</span>
          <div className={`flex items-center gap-1.5 text-xs font-bold ${step >= 2 ? 'text-[#1490A8]' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${step >= 2 ? 'bg-[#1490A8] text-white' : 'bg-slate-200 text-slate-600'}`}>2</span>
            <span>Pays</span>
          </div>
          <span className="text-slate-300">›</span>
          <div className={`flex items-center gap-1.5 text-xs font-bold ${step >= 3 ? 'text-[#1490A8]' : 'text-slate-400'}`}>
            <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${step >= 3 ? 'bg-[#1490A8] text-white' : 'bg-slate-200 text-slate-600'}`}>3</span>
            <span>Région & Langue</span>
          </div>
        </div>

        {/* STEP 1 : CHOISIS TA LANGUE */}
        {step === 1 && (
          <div className="space-y-4 animate-in fade-in">
            <h3 className="font-display font-black text-lg text-slate-800 dark:text-slate-100 text-center">
              Étape 1 : Choisis ta langue / Choose your language
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <button
                type="button"
                onClick={() => {
                  setSelectedLang('fr');
                  setStep(2);
                }}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-2 transition-all ${
                  selectedLang === 'fr'
                    ? 'border-[#1490A8] bg-[#1490A8]/10 text-[#071A3E] dark:text-white font-black shadow-md'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold'
                }`}
              >
                <span className="text-3xl">🇫🇷</span>
                <span className="text-sm">FRANÇAIS</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setSelectedLang('en');
                  setStep(2);
                }}
                className={`p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-2 transition-all ${
                  selectedLang === 'en'
                    ? 'border-[#1490A8] bg-[#1490A8]/10 text-[#071A3E] dark:text-white font-black shadow-md'
                    : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold'
                }`}
              >
                <span className="text-3xl">🇬🇧</span>
                <span className="text-sm">ENGLISH</span>
              </button>

              <button
                type="button"
                title="Autres Langues / Other Languages"
                onClick={() => setShowAllLangsModal(true)}
                className="p-4 rounded-2xl border-2 border-dashed border-[#1490A8] bg-[#1490A8]/5 hover:bg-[#1490A8]/10 flex flex-col items-center justify-center gap-2 text-[#1490A8] transition-all font-black"
              >
                <span className="text-3xl">➕</span>
                <span className="text-sm">AUTRES ( + )</span>
              </button>
            </div>
          </div>
        )}

        {/* STEP 2 : CHOISIS TON PAYS */}
        {step === 2 && (
          <div className="space-y-4 animate-in fade-in">
            <div className="text-center space-y-1">
              <h3 className="font-display font-black text-lg text-slate-800 dark:text-slate-100 text-center">
                Étape 2 : Choisis ton pays / Choose your country
              </h3>
              {detectedCountryCode && (
                <p className="text-xs font-bold text-[#1490A8]">
                  📍 Pays détecté automatiquement :{' '}
                  {WORLD_COUNTRIES.find((c) => c.code === detectedCountryCode.toUpperCase())?.flag}{' '}
                  {WORLD_COUNTRIES.find((c) => c.code === detectedCountryCode.toUpperCase())?.name || detectedCountryCode.toUpperCase()}
                </p>
              )}
            </div>
            <div className="relative">
              <Search className="absolute left-3.5 top-3.5 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Rechercher un pays (ex: RDC, Cameroun, France, USA, Brésil...)"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1490A8]"
              />
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 no-scrollbar">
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
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-left transition-all ${
                      active
                        ? 'bg-[#071A3E] text-[#FFC107] font-black shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{c.flag}</span>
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
            <div className="flex justify-between pt-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
              >
                ← Retour
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-6 py-2.5 rounded-xl bg-[#1490A8] text-white text-xs font-bold flex items-center gap-1.5 shadow-md hover:opacity-90"
              >
                <span>Continuer</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* STEP 3 : CHOISIS TA LANGUE DANS TON PAYS */}
        {step === 3 && (
          <div className="space-y-4 animate-in fade-in">
            <h3 className="font-display font-black text-lg text-slate-800 dark:text-slate-100 text-center">
              Étape 3 : Langue officielle & nationale ({currentCountryInfo.flag} {currentCountryInfo.name})
            </h3>

            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">
                  Langues officielles du pays :
                </h4>
                <div className="flex flex-wrap gap-2">
                  {currentCountryInfo.officialLanguages.map((ol) => (
                    <button
                      key={ol}
                      type="button"
                      onClick={() => setSelectedLang(ol)}
                      className={`px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${
                        selectedLang === ol
                          ? 'bg-[#071A3E] text-[#FFC107] shadow-sm'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {ol === 'fr' ? 'Français' : ol === 'en' ? 'English' : ol === 'pt' ? 'Português' : ol}
                    </button>
                  ))}
                </div>
              </div>

              {currentCountryInfo.nationalLanguages && currentCountryInfo.nationalLanguages.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <h4 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                    Langues nationales (Facultatif) :
                  </h4>
                  <p className="text-[11px] text-slate-500 mb-2">
                    Si vous le souhaitez, traduisez tout le site dans votre langue nationale :
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {currentCountryInfo.nationalLanguages.map((nl) => {
                      const langCodeMapping: Record<string, SiteLanguage> = {
                        'Lingala': 'ln',
                        'Swahili': 'sw',
                        'Tshiluba': 'fr',
                        'Kikongo': 'fr',
                      };
                      const mappedCode = langCodeMapping[nl] || 'ln';
                      const active = selectedLang === mappedCode;
                      return (
                        <button
                          key={nl}
                          type="button"
                          onClick={() => setSelectedLang(mappedCode)}
                          className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                            active
                              ? 'bg-[#1490A8] text-white shadow-sm'
                              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          🗣️ {nl}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-between pt-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-bold"
              >
                ← Retour
              </button>
              <button
                type="button"
                onClick={() => completeEntry(selectedCountryCode, selectedLang)}
                className="px-8 py-3 rounded-xl bg-gradient-to-r from-[#071A3E] to-[#1490A8] text-[#FFC107] font-display font-black text-sm shadow-xl hover:opacity-95 transition-all flex items-center gap-2"
              >
                <Sparkles className="w-4 h-4 text-[#FFC107]" />
                <span>ENTRER SUR NAYOPRO</span>
              </button>
            </div>
          </div>
        )}

        {/* ALL LANGUAGES MODAL (when clicking +) */}
        {showAllLangsModal && (
          <div className="fixed inset-0 z-60 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-6 max-w-md w-full space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                  Toutes les langues du monde
                </h4>
                <button
                  type="button"
                  onClick={() => setShowAllLangsModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold"
                >
                  ✕
                </button>
              </div>
              <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1 no-scrollbar">
                {[...SITE_LANGUAGES, ...customLanguages.map(cl => ({ code: cl.code as SiteLanguage, name: cl.name, flag: cl.flag, short: cl.code.toUpperCase() }))].map((sl) => (
                  <button
                    key={sl.code}
                    type="button"
                    onClick={() => {
                      setSelectedLang(sl.code);
                      setShowAllLangsModal(false);
                      setStep(2);
                    }}
                    className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold text-left transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-xl">{sl.flag}</span>
                      <span>{'label' in sl ? sl.label : (sl as any).name}</span>
                    </div>
                    <span className="font-mono text-xs font-bold text-[#1490A8]">{sl.code.toUpperCase()}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
