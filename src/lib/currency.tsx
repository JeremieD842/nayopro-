import React, { createContext, useContext, useState } from 'react';
import type { CurrencyCode, ExchangeRates } from '../types.ts';
import { useLanguage, tx } from './i18n.tsx';
import {
  DEFAULT_EXCHANGE_RATES,
  WORLD_CURRENCIES,
  convertFromCdf,
  formatAllThreeCurrencies,
  formatPriceInCurrency,
  formatSingleCurrency,
} from './currencyMath.ts';

export * from './currencyMath.ts';

interface CurrencyContextValue {
  currency: CurrencyCode;
  setCurrency: (next: CurrencyCode) => void;
  country: string;
  setCountry: (next: string) => void;
  rates: ExchangeRates;
  formatPrimary: (amountCdf: number) => string;
  formatTriple: (amountCdf: number) => string;
  convert: (amountCdf: number) => number;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: 'CDF',
  setCurrency: () => {},
  country: '',
  setCountry: () => {},
  rates: DEFAULT_EXCHANGE_RATES,
  formatPrimary: (amountCdf) => formatPriceInCurrency(amountCdf, 'CDF', DEFAULT_EXCHANGE_RATES),
  formatTriple: (amountCdf) => formatAllThreeCurrencies(amountCdf, DEFAULT_EXCHANGE_RATES),
  convert: (amountCdf) => convertFromCdf(amountCdf, 'CDF', DEFAULT_EXCHANGE_RATES),
});

export const CurrencyProvider: React.FC<{
  rates: ExchangeRates;
  children: React.ReactNode;
}> = ({ rates, children }) => {
  const [currency, setCurrencyState] = useState<CurrencyCode>('CDF');
  const [country, setCountryState] = useState<string>('');

  const setCurrency = (next: CurrencyCode) => {
    setCurrencyState(next);
  };

  const setCountry = (next: string) => {
    setCountryState(next);
  };

  const value: CurrencyContextValue = {
    currency,
    setCurrency,
    country,
    setCountry,
    rates,
    formatPrimary: (amountCdf: number) => formatPriceInCurrency(amountCdf, currency, rates),
    formatTriple: (amountCdf: number) => formatAllThreeCurrencies(amountCdf, rates),
    convert: (amountCdf: number) => convertFromCdf(amountCdf, currency, rates),
  };

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
};

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}

export const CurrencySelector: React.FC<{
  compact?: boolean;
  dark?: boolean;
}> = ({ compact = false, dark = false }) => {
  const { lang } = useLanguage();
  const { currency, setCurrency, setCountry, rates } = useCurrency();
  const [showModal, setShowModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

  const fixedOptions: { code: CurrencyCode; label: string; title: string }[] = [
    { code: 'USD', label: '$', title: 'Dollar Américain' },
    { code: 'EUR', label: '€', title: 'Euro' },
    { code: 'CDF', label: 'CDF', title: 'Franc Congolais' },
  ];

  const currentMeta = WORLD_CURRENCIES.find((c) => c.code.toUpperCase() === String(currency).toUpperCase());
  const isCustomOrOther = !fixedOptions.some((o) => o.code === currency);

  const filteredCurrencies = WORLD_CURRENCIES.filter(
    (c) =>
      c.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      c.country.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <>
      <div
        role="group"
        aria-label={tx(lang, 'Sélecteur de devise mondiale', 'Kopona mbongo ya mokili mobimba', 'World currency selector', 'Chagua sarafu ya dunia')}
        className={`inline-flex items-center rounded-xl p-0.5 border shrink-0 gap-1 ${
          dark ? 'bg-white/10 border-white/20' : 'bg-slate-100 border-slate-200'
        }`}
      >
        {fixedOptions.map((opt) => {
          const active = currency === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              onClick={() => setCurrency(opt.code)}
              aria-pressed={active}
              title={opt.title}
              className={`font-mono-num font-extrabold rounded-lg transition-colors whitespace-nowrap ${
                compact ? 'px-2 py-1 text-[11px] min-h-[30px]' : 'px-3 py-1.5 text-xs min-h-[36px]'
              } ${
                active
                  ? dark
                    ? 'bg-[#FFC107] text-[#0A2A5E]'
                    : 'bg-[#0A2A5E] text-[#FFC107]'
                  : dark
                    ? 'text-white hover:bg-white/10'
                    : 'text-slate-700 hover:bg-white'
              }`}
            >
              {opt.label}
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setShowModal(true)}
          title="Autres monnaies du monde (Brésil, Congo Brazza, Sénégal...)"
          className={`font-mono-num font-extrabold rounded-lg transition-colors whitespace-nowrap px-2.5 py-1 text-xs inline-flex items-center gap-1 ${
            isCustomOrOther
              ? dark
                ? 'bg-[#FFC107] text-[#0A2A5E]'
                : 'bg-[#0A2A5E] text-[#FFC107]'
              : dark
                ? 'text-white hover:bg-white/10 bg-white/5'
                : 'text-slate-700 hover:bg-white bg-white'
          }`}
        >
          <span>🌐</span>
          <span className="truncate max-w-[70px]">{isCustomOrOther ? currency : 'Monde'}</span>
        </button>
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 max-w-md w-full p-6 space-y-4 my-auto animate-in fade-in zoom-in-95">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                  {tx(lang, 'Choisir une Monnaie Mondiale', 'Pona Mbongo ya Mokili', 'Choose World Currency', 'Chagua Sarafu ya Dunia')}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {tx(
                    lang,
                    'Tapez le pays ou le code (ex: Brésil, XAF, BRL, Sénégal...)',
                    'Koma ekolo to code (ex: Brésil, XAF, BRL...)',
                    'Type country or currency code (e.g. Brazil, XAF, BRL...)',
                    'Andika nchi au nambari ya sarafu...'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 font-bold hover:bg-slate-200"
              >
                ✕
              </button>
            </div>

            <div className="relative">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={tx(lang, 'Rechercher un pays, une monnaie (ex: XAF, Brésil)...', 'Luka ekolo, mbongo...', 'Search country, currency...', 'Tafuta nchi, sarafu...')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-2.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1490A8]"
              />
            </div>

            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1 no-scrollbar">
              {filteredCurrencies.map((c) => {
                const active = currency.toUpperCase() === c.code.toUpperCase();
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => {
                      setCurrency(c.code as CurrencyCode);
                      setCountry(c.country);
                      setShowModal(false);
                    }}
                    className={`w-full flex items-center justify-between px-4 py-3 rounded-xl text-left transition-all ${
                      active
                        ? 'bg-[#071A3E] text-[#FFC107] font-black shadow-md'
                        : 'bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-sm px-2 py-0.5 rounded bg-white/20">{c.code}</span>
                        <span className="text-sm font-bold">{c.name}</span>
                      </div>
                      <p className="text-[11px] opacity-80 mt-0.5">{c.country}</p>
                    </div>
                    <span className="font-mono font-bold text-sm px-2.5 py-1 rounded-lg bg-black/10">{c.symbol}</span>
                  </button>
                );
              })}
            </div>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 px-3 py-2 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              {rates.rateSource === 'admin' && rates.updatedAt ? (
                <span>
                  {tx(
                    lang,
                    `Taux gérés par l'Admin NAYOpro (mis à jour le ${new Date(rates.updatedAt).toLocaleDateString('fr-FR')}). USD et EUR toujours disponibles ; CDF non imposé.`,
                    'Taux ebongisami na Admin NAYOpro. USD mpe EUR ezali ntango nyonso.',
                    `Rates managed by NAYOpro Admin (updated ${new Date(rates.updatedAt).toLocaleDateString('en-US')}). USD and EUR always available; CDF not forced.`,
                    'Viwango vinadhibitiwa na Admin NAYOpro. USD na EUR zinapatikana kila wakati.'
                  )}
                </span>
              ) : (
                <span>
                  {tx(
                    lang,
                    "Taux indicatif interne (non officiel tant que l'Admin n'a pas validé le taux du jour). USD et EUR toujours disponibles ; CDF non imposé.",
                    'Taux ya kolakisa kaka (ya leta te). USD mpe EUR ezali ntango nyonso.',
                    'Internal indicative rate (not official until confirmed by Admin). USD and EUR always available; CDF not forced.',
                    'Kiwango cha ndani cha makadirio (si rasmi hadi Admin athibitishe).'
                  )}
                </span>
              )}
            </div>

            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="px-5 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold hover:bg-[#071A3E]/90"
              >
                {tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const MultiPrice: React.FC<{
  amountCdf: number;
  suffix?: string;
  inline?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
  inverted?: boolean;
}> = ({ amountCdf, suffix = '', inline = false, size = 'md', className = '', inverted = false }) => {
  const { currency, rates } = useCurrency();
  const cdfVal = formatSingleCurrency(convertFromCdf(amountCdf, 'CDF', rates), 'CDF');
  const usdVal = formatSingleCurrency(convertFromCdf(amountCdf, 'USD', rates), 'USD');
  const eurVal = formatSingleCurrency(convertFromCdf(amountCdf, 'EUR', rates), 'EUR');
  const primary = formatPriceInCurrency(amountCdf, currency, rates);

  const primarySizeClass =
    size === 'lg'
      ? 'text-2xl sm:text-3xl'
      : size === 'md'
        ? 'text-base sm:text-lg'
        : size === 'sm'
          ? 'text-sm'
          : 'text-xs';

  const parts: { code: CurrencyCode; text: string }[] = [
    { code: 'CDF', text: cdfVal },
    { code: 'USD', text: usdVal },
    { code: 'EUR', text: eurVal },
  ];

  if (inline) {
    return (
      <span
        className={`font-mono-num inline-flex flex-wrap items-center gap-1 font-bold ${primarySizeClass} ${
          inverted ? 'text-white' : 'text-[#0A2A5E]'
        } ${className}`}
      >
        {parts.map((p, idx) => (
          <React.Fragment key={p.code}>
            {idx > 0 && <span className="text-slate-400 font-normal">/</span>}
            <span
              className={
                p.code === currency
                  ? inverted
                    ? 'font-extrabold text-[#FFC107]'
                    : 'font-extrabold text-[#0A2A5E]'
                  : inverted
                    ? 'text-slate-200 font-semibold'
                    : 'text-slate-600 font-semibold'
              }
            >
              {p.text}
            </span>
          </React.Fragment>
        ))}
        {suffix ? <span className="text-[11px] font-semibold">{suffix}</span> : null}
      </span>
    );
  }

  return (
    <div className={`font-mono-num ${className}`}>
      <p className={`font-extrabold leading-tight ${primarySizeClass} ${inverted ? 'text-[#FFC107]' : 'text-[#0A2A5E]'}`}>
        {primary}
        {suffix ? <span className="text-xs font-semibold ml-1">{suffix}</span> : null}
      </p>
      <p className={`text-[11px] mt-0.5 leading-snug ${inverted ? 'text-slate-200' : 'text-slate-600'}`}>
        {parts.map((p, idx) => (
          <React.Fragment key={p.code}>
            {idx > 0 && <span className="mx-1 text-slate-400">/</span>}
            <span
              className={
                p.code === currency
                  ? inverted
                    ? 'font-extrabold text-[#00C2A8]'
                    : 'font-extrabold text-[#0A2A5E] underline decoration-[#00C2A8] decoration-2'
                  : 'font-semibold'
              }
            >
              {p.text}
            </span>
          </React.Fragment>
        ))}
      </p>
    </div>
  );
};
