import React, { createContext, useContext, useEffect, useState } from 'react';
import type { SiteLanguage } from '../types.ts';
import { WORLD_COUNTRIES, type WorldCountry } from '../data/worldCountries.ts';

export interface CountryInfo {
  code: string;
  name: string;
  dialCode: string;
  flag: string;
  currency: string;
  officialLanguages: SiteLanguage[];
  nationalLanguages: string[];
  localPaymentMethods: string[];
}

export const COUNTRIES_DATABASE: Record<string, CountryInfo> = {
  CD: {
    code: 'CD',
    name: 'RDC (Congo Kinshasa)',
    dialCode: '+243',
    flag: '🇨🇩',
    currency: 'CDF',
    officialLanguages: ['fr'],
    nationalLanguages: ['Lingala', 'Swahili', 'Tshiluba', 'Kikongo'],
    localPaymentMethods: ['M-Pesa', 'Orange Money', 'Airtel Money'],
  },
  CM: {
    code: 'CM',
    name: 'Cameroun',
    dialCode: '+237',
    flag: '🇨🇲',
    currency: 'XAF',
    officialLanguages: ['fr', 'en'],
    nationalLanguages: ['Ewondo', 'Douala', 'Fulfulde'],
    localPaymentMethods: ['MTN MoMo', 'Orange Money'],
  },
  SN: {
    code: 'SN',
    name: 'Sénégal',
    dialCode: '+221',
    flag: '🇸🇳',
    currency: 'XOF',
    officialLanguages: ['fr'],
    nationalLanguages: ['Wolof', 'Pulaar'],
    localPaymentMethods: ['Wave', 'Orange Money'],
  },
  CI: {
    code: 'CI',
    name: "Côte d'Ivoire",
    dialCode: '+225',
    flag: '🇨🇮',
    currency: 'XOF',
    officialLanguages: ['fr'],
    nationalLanguages: ['Baoulé', 'Dioula'],
    localPaymentMethods: ['Wave', 'Orange Money', 'MTN MoMo'],
  },
  FR: {
    code: 'FR',
    name: 'France',
    dialCode: '+33',
    flag: '🇫🇷',
    currency: 'EUR',
    officialLanguages: ['fr'],
    nationalLanguages: ['Breton', 'Basque', 'Corse'],
    localPaymentMethods: ['Carte Bancaire', 'PayPal', 'Apple Pay'],
  },
  US: {
    code: 'US',
    name: 'États-Unis',
    dialCode: '+1',
    flag: '🇺🇸',
    currency: 'USD',
    officialLanguages: ['en'],
    nationalLanguages: ['Spanish'],
    localPaymentMethods: ['Credit Card', 'PayPal', 'Apple Pay'],
  },
  BR: {
    code: 'BR',
    name: 'Brésil',
    dialCode: '+55',
    flag: '🇧🇷',
    currency: 'BRL',
    officialLanguages: ['pt'],
    nationalLanguages: ['Tupi'],
    localPaymentMethods: ['PIX', 'Cartão', 'PayPal'],
  },
};

export function getCountryInfo(countryCode: string): CountryInfo {
  const upper = (countryCode || 'CD').toUpperCase();
  if (COUNTRIES_DATABASE[upper]) return COUNTRIES_DATABASE[upper];
  const found = WORLD_COUNTRIES.find((c) => c.code.toUpperCase() === upper);
  return {
    code: found?.code || 'CD',
    name: found?.name || 'RDC (Congo Kinshasa)',
    dialCode: found?.dialCode || '+243',
    flag: found?.flag || '🇨🇩',
    currency: upper === 'FR' ? 'EUR' : upper === 'US' ? 'USD' : 'CDF',
    officialLanguages: ['fr'],
    nationalLanguages: ['Lingala'],
    localPaymentMethods: ['M-Pesa', 'Orange Money', 'Carte'],
  };
}

interface CountryLanguageContextValue {
  country: CountryInfo;
  setCountry: (code: string) => void;
  detectedCountryCode: string | null;
  ipDetectedFrom: string | null;
  language: SiteLanguage;
  setLanguage: (lang: SiteLanguage) => void;
  entryCompleted: boolean;
  completeEntry: (countryCode: string, lang: SiteLanguage) => void;
  openEntryWizard: () => void;
  customLanguages: Array<{ code: string; name: string; flag: string }>;
  addCustomLanguage: (lang: { code: string; name: string; flag: string }) => void;
  removeCustomLanguage: (code: string) => void;
}

const CountryLanguageContext = createContext<CountryLanguageContextValue>({
  country: COUNTRIES_DATABASE['CD'],
  setCountry: () => {},
  detectedCountryCode: null,
  ipDetectedFrom: null,
  language: 'fr',
  setLanguage: () => {},
  entryCompleted: false,
  completeEntry: () => {},
  openEntryWizard: () => {},
  customLanguages: [],
  addCustomLanguage: () => {},
  removeCustomLanguage: () => {},
});

export const CountryLanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [country, setCountryState] = useState<CountryInfo>(() => {
    if (typeof window === 'undefined') return COUNTRIES_DATABASE['CD'];
    const saved = localStorage.getItem('nayopro_selected_country');
    return saved ? getCountryInfo(saved) : COUNTRIES_DATABASE['CD'];
  });
  const [detectedCountryCode, setDetectedCountryCode] = useState<string | null>(null);
  const [ipDetectedFrom, setIpDetectedFrom] = useState<string | null>(null);

  const [language, setLanguageState] = useState<SiteLanguage>(() => {
    if (typeof window === 'undefined') return 'fr';
    const saved = localStorage.getItem('nayopro_selected_language');
    return (saved as SiteLanguage) || 'fr';
  });

  const [entryCompleted, setEntryCompleted] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem('nayopro_entry_completed') === 'true';
  });

  const [customLanguages, setCustomLanguages] = useState<Array<{ code: string; name: string; flag: string }>>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const saved = localStorage.getItem('nayopro_custom_languages');
      return saved ? JSON.parse(saved) : [
        { code: 'zh', name: 'Chinois Mandarin', flag: '🇨🇳' },
        { code: 'ar', name: 'Arabe', flag: '🇸🇦' },
      ];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    let active = true;
    fetch('/api/public/country-access')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!active || !data || typeof data.detectedCountryCode !== 'string') return;
        const code = data.detectedCountryCode.trim().toUpperCase();
        if (!code) return;
        setDetectedCountryCode(code);
        setIpDetectedFrom(typeof data.detectedFrom === 'string' ? data.detectedFrom : null);
        // If user hasn't manually completed entry yet, pre-fill country from IP detection
        if (localStorage.getItem('nayopro_entry_completed') !== 'true') {
          setCountryState(getCountryInfo(code));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const setCountry = (code: string) => {
    const info = getCountryInfo(code);
    setCountryState(info);
    localStorage.setItem('nayopro_selected_country', info.code);
  };

  const setLanguage = (nextLang: SiteLanguage) => {
    setLanguageState(nextLang);
    localStorage.setItem('nayopro_selected_language', nextLang);
  };

  const completeEntry = (countryCode: string, lang: SiteLanguage) => {
    setCountry(countryCode);
    setLanguage(lang);
    setEntryCompleted(true);
    localStorage.setItem('nayopro_entry_completed', 'true');
  };

  const openEntryWizard = () => {
    setEntryCompleted(false);
    localStorage.removeItem('nayopro_entry_completed');
  };

  const addCustomLanguage = (langObj: { code: string; name: string; flag: string }) => {
    const next = [...customLanguages.filter((l) => l.code !== langObj.code), langObj];
    setCustomLanguages(next);
    localStorage.setItem('nayopro_custom_languages', JSON.stringify(next));
  };

  const removeCustomLanguage = (code: string) => {
    const next = customLanguages.filter((l) => l.code !== code);
    setCustomLanguages(next);
    localStorage.setItem('nayopro_custom_languages', JSON.stringify(next));
  };

  return (
    <CountryLanguageContext.Provider
      value={{
        country,
        setCountry,
        detectedCountryCode,
        ipDetectedFrom,
        language,
        setLanguage,
        entryCompleted,
        completeEntry,
        openEntryWizard,
        customLanguages,
        addCustomLanguage,
        removeCustomLanguage,
      }}
    >
      {children}
    </CountryLanguageContext.Provider>
  );
};

export function useCountryLanguage(): CountryLanguageContextValue {
  return useContext(CountryLanguageContext);
}
