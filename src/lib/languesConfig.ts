import type { AppLanguage, SiteLanguage } from '../types.ts';

export interface LangueEntreeOption {
  code: 'fr' | 'en' | 'ln' | 'sw' | 'kg' | 'lua' | 'es' | 'pt';
  nom: string;
  flag: string;
  appLang: AppLanguage;
  siteLang: SiteLanguage;
}

// ÉTAPE 1 - AVANT D'ENTRER : Grand choix
export const LANGUES_ENTREE: readonly LangueEntreeOption[] = [
  { code: 'fr', nom: 'Français', flag: '🇫🇷', appLang: 'fr', siteLang: 'fr' },
  { code: 'en', nom: 'English', flag: '🇬🇧', appLang: 'en', siteLang: 'en' },
  { code: 'ln', nom: 'Lingala', flag: '🇨🇩', appLang: 'ln', siteLang: 'ln' },
  { code: 'sw', nom: 'Swahili', flag: '🇹🇿', appLang: 'sw', siteLang: 'sw' },
  { code: 'kg', nom: 'Kikongo', flag: '🇨🇩', appLang: 'fr', siteLang: 'fr' },
  { code: 'lua', nom: 'Tshiluba', flag: '🇨🇩', appLang: 'fr', siteLang: 'fr' },
  { code: 'es', nom: 'Español', flag: '🇪🇸', appLang: 'es', siteLang: 'es' },
  { code: 'pt', nom: 'Português', flag: '🇵🇹', appLang: 'pt', siteLang: 'pt' },
] as const;

// ÉTAPE 2 - DANS LA PLATEFORME : Seulement 2 langues (Français + Anglais)
export const LANGUES_INTERIEUR = ['fr', 'en'] as const;
export type LangueInterieur = (typeof LANGUES_INTERIEUR)[number];

export const LANGUES_INTERIEUR_OPTIONS: ReadonlyArray<{
  code: LangueInterieur;
  short: string;
  label: string;
  flag: string;
}> = [
  { code: 'fr', short: 'FR', label: 'Français', flag: '🇫🇷' },
  { code: 'en', short: 'EN', label: 'English', flag: '🇬🇧' },
];

export const LANGUE_INTERIEUR_ERROR_FR =
  'Dans la plateforme, seules 2 langues : Français et Anglais.';

export function traduireToutLeSite(langue: string): void {
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = langue;
  }
}

export function choisirLangueEntree(code: string): LangueEntreeOption {
  const matched =
    LANGUES_ENTREE.find((item) => item.code === code) || LANGUES_ENTREE[0];
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('langue_entree', matched.code);
    }
  } catch {
    // ignore storage errors
  }
  traduireToutLeSite(matched.code);
  return matched;
}

export function changerLangueInterieur(
  langue: string
): { ok: true; lang: LangueInterieur } | { ok: false; message: string } {
  if (!(LANGUES_INTERIEUR as readonly string[]).includes(langue)) {
    return { ok: false, message: LANGUE_INTERIEUR_ERROR_FR };
  }
  const safeLang = langue as LangueInterieur;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem('langue_nayo', safeLang);
    }
  } catch {
    // ignore storage errors
  }
  traduireToutLeSite(safeLang);
  return { ok: true, lang: safeLang };
}
