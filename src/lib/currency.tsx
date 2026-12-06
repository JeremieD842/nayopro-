import React, { createContext, useContext, useState } from 'react';
import type { CurrencyCode, ExchangeRates } from '../types.ts';
import { useLanguage, tx } from './i18n.tsx';
import {
  DEFAULT_EXCHANGE_RATES,
  convertFromCdf,
  formatAllThreeCurrencies,
  formatPriceInCurrency,
  formatSingleCurrency,
} from './currencyMath.ts';

export * from './currencyMath.ts';

interface CurrencyContextValue {
  currency: CurrencyCode;
  setCurrency: (next: CurrencyCode) => void;
  rates: ExchangeRates;
  formatPrimary: (amountCdf: number) => string;
  formatTriple: (amountCdf: number) => string;
  convert: (amountCdf: number) => number;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: 'CDF',
  setCurrency: () => {},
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

  const setCurrency = (next: CurrencyCode) => {
    setCurrencyState(next);
  };

  const value: CurrencyContextValue = {
    currency,
    setCurrency,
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
  const { currency, setCurrency } = useCurrency();
  const options: { code: CurrencyCode; label: string }[] = [
    { code: 'CDF', label: 'CDF' },
    { code: 'USD', label: '$' },
    { code: 'EUR', label: '€' },
  ];

  return (
    <div
      role="group"
      aria-label={tx(lang, 'Sélecteur de devise CDF, Dollar, Euro', 'Kopona mbongo CDF, Dollar, Euro', 'Currency selector CDF, Dollar, Euro', 'Chagua sarafu CDF, Dola, Euro')}
      className={`inline-flex items-center rounded-xl p-0.5 border shrink-0 ${
        dark
          ? 'bg-white/10 border-white/20'
          : 'bg-slate-100 border-slate-200'
      }`}
    >
      {options.map((opt) => {
        const active = currency === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setCurrency(opt.code)}
            aria-pressed={active}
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
    </div>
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
