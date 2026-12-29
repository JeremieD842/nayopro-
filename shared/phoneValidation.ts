import { normalizeKinshasaPhone } from '../src/lib/geo.ts';

export const RDC_PHONE_REGEX = /^243[89]\d{8}$/;
export const RDC_PHONE_ERROR_MESSAGE =
  'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19';
export const NON_RDC_PHONE_ERROR_MESSAGE =
  'Numéro de téléphone invalide (au moins 8 chiffres).';

export interface StrictPhoneValidationResult {
  ok: boolean;
  error?: string;
  normalized: string;
  canonical: string;
  isRdc: boolean;
  isNonRdc: boolean;
}

export interface StrictPhoneValidationOptions {
  required?: boolean;
  countryCode?: string;
  dialCode?: string;
}

/**
 * Règle unique partagée client & serveur pour valider les téléphones.
 * - `normalizeKinshasaPhone` reste inchangée (compatibilité totale avec les index `ph_` existants).
 * - Toute lettre ou caractère invalide dans la saisie brute est refusé avant normalisation.
 * - Pour tout numéro RDC (`243...` ou commençant par `0` hors indicatif étranger explicite),
 *   exige exactement 12 chiffres : `^243[89]\d{8}$`.
 * - Pour un numéro non-RDC (indicatif ≠ 243 et ne commençant pas par 0), conserve la validation
 *   actuelle (>= 8 chiffres).
 */
export function validateStrictPhone(
  rawInput: unknown,
  options: StrictPhoneValidationOptions = {}
): StrictPhoneValidationResult {
  const raw = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!raw) {
    if (options.required) {
      return {
        ok: false,
        error: RDC_PHONE_ERROR_MESSAGE,
        normalized: '',
        canonical: '',
        isRdc: true,
        isNonRdc: false,
      };
    }
    return {
      ok: true,
      normalized: '',
      canonical: '',
      isRdc: false,
      isNonRdc: false,
    };
  }

  // Refuser immédiatement toute lettre ou caractère parasite avant normalisation
  if (/[a-zA-ZÀ-ÿ]/.test(raw) || /[^\d+\s\-().]/.test(raw)) {
    return {
      ok: false,
      error: RDC_PHONE_ERROR_MESSAGE,
      normalized: '',
      canonical: '',
      isRdc: true,
      isNonRdc: false,
    };
  }

  const compact = raw.replace(/\s+/g, '');
  const dialDigits = options.dialCode ? options.dialCode.replace(/\D/g, '') : '';
  const countryUpper = options.countryCode ? options.countryCode.trim().toUpperCase() : '';
  const explicitNonRdc = Boolean(
    (countryUpper && countryUpper !== 'CD') || (dialDigits && dialDigits !== '243')
  );

  // Si l'utilisateur a choisi un pays étranger (dialCode ≠ 243), préfixer avant normalisation
  let inputForNorm = compact;
  if (explicitNonRdc && !compact.startsWith('+') && !compact.startsWith('00')) {
    const localDigits = compact.replace(/\D/g, '');
    const stripped = localDigits.startsWith('0') ? localDigits.slice(1) : localDigits;
    if (dialDigits) {
      inputForNorm = stripped.startsWith(dialDigits) && stripped.length >= dialDigits.length + 6
        ? `+${stripped}`
        : `+${dialDigits}${stripped}`;
    }
  }

  const normalized = normalizeKinshasaPhone(inputForNorm);
  const isRdc =
    !explicitNonRdc &&
    (normalized.startsWith('243') ||
      compact.startsWith('0') ||
      compact.startsWith('+243') ||
      compact.startsWith('00243'));

  if (isRdc) {
    if (!RDC_PHONE_REGEX.test(normalized)) {
      return {
        ok: false,
        error: RDC_PHONE_ERROR_MESSAGE,
        normalized,
        canonical: '',
        isRdc: true,
        isNonRdc: false,
      };
    }
    return {
      ok: true,
      normalized,
      canonical: `+${normalized}`,
      isRdc: true,
      isNonRdc: false,
    };
  }

  // Numéro non-RDC : conserver la validation actuelle (>= 8 chiffres)
  if (normalized.length < 8) {
    return {
      ok: false,
      error: NON_RDC_PHONE_ERROR_MESSAGE,
      normalized,
      canonical: '',
      isRdc: false,
      isNonRdc: true,
    };
  }

  return {
    ok: true,
    normalized,
    canonical: normalized.length >= 9 ? `+${normalized}` : raw,
    isRdc: false,
    isNonRdc: true,
  };
}

export type PhoneAuditClassification =
  | 'EMPTY'
  | 'VALID_RDC'
  | 'ABNORMAL_243'
  | 'NON_RDC';

export interface PhoneAuditResult {
  classification: PhoneAuditClassification;
  digitsLength: number;
}

/**
 * Classifie un numéro stocké pour l'audit lecture seule (sans jamais retourner la valeur du numéro).
 */
export function classifyPhoneForAudit(rawInput: unknown): PhoneAuditResult {
  const raw = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!raw) {
    return { classification: 'EMPTY', digitsLength: 0 };
  }
  const hasLetter = /[a-zA-ZÀ-ÿ]/.test(raw);
  const compact = raw.replace(/\s+/g, '');
  const normalized = normalizeKinshasaPhone(compact);
  if (normalized.startsWith('243') || compact.startsWith('0')) {
    if (hasLetter || !RDC_PHONE_REGEX.test(normalized)) {
      return { classification: 'ABNORMAL_243', digitsLength: normalized.length };
    }
    return { classification: 'VALID_RDC', digitsLength: normalized.length };
  }
  return { classification: 'NON_RDC', digitsLength: normalized.length };
}

/**
 * Masque un numéro pour l'affichage d'aide sans exposer le numéro complet (ex. +24389****01).
 */
export function maskPhoneForDisplay(rawInput: unknown): string {
  const raw = typeof rawInput === 'string' ? rawInput.trim() : '';
  if (!raw) return '—';
  const digits = raw.replace(/\D/g, '');
  if (digits.length <= 4) return '****';
  if (digits.length <= 7) {
    return `${raw.startsWith('+') ? '+' : ''}${digits.slice(0, 3)}****${digits.slice(-1)}`;
  }
  return `${raw.startsWith('+') || digits.startsWith('243') ? '+' : ''}${digits.slice(0, 5)}****${digits.slice(-2)}`;
}

/**
 * Indique si le compte connecté doit voir l'écran de correction de téléphone incomplet,
 * même sur un conteneur froid où `phone` n'est pas en mémoire locale (`phoneStatus` issu d'`auth_lookup`).
 */
export function needsIncompletePhoneFix(user: {
  phone?: string | null;
  phoneStatus?: string | null;
  pendingPhoneFix?: boolean | null;
}): boolean {
  if (!user) return false;
  if (user.pendingPhoneFix) return false;
  if (user.phoneStatus === 'ABNORMAL_243') return true;
  return classifyPhoneForAudit(user.phone).classification === 'ABNORMAL_243';
}

export interface LoginIdentifierPhoneNormalization {
  isPhone: boolean;
  /** Forme canonique avec + (ex: +243853596856), identique à `canonical` de l'inscription */
  canonicalPhone: string;
  /** Forme normalisée chiffres pour l'index `ph_` existant (ex: 243853596856) */
  lookupPhoneDigits: string;
  /** Identifiant prêt pour la connexion (`canonicalPhone` si téléphone, sinon l'identifiant nettoyé) */
  identifierForLogin: string;
}

/**
 * Normalisation unique partagée client & serveur pour l'identifiant téléphone à la connexion :
 * - Ignore espaces, tirets, parenthèses et points.
 * - Applique `normalizeKinshasaPhone` (même règle qu'à l'inscription) :
 *   0XXXXXXXXX -> +243XXXXXXXXX, 243XXXXXXXXX -> +243XXXXXXXXX, +243XXXXXXXXX -> +243XXXXXXXXX.
 * - Laisse intacts les e-mails et Codes Matricules (`NAYO-...`).
 */
export function normalizeLoginIdentifierPhone(rawInput: unknown): LoginIdentifierPhoneNormalization {
  const raw =
    typeof rawInput === 'string'
      ? rawInput.replace(/[\u200B-\u200D\uFEFF]/g, '').trim()
      : '';
  if (!raw || raw.includes('@') || /^NAYO-/i.test(raw) || /[a-zA-ZÀ-ÿ]/.test(raw)) {
    return {
      isPhone: false,
      canonicalPhone: '',
      lookupPhoneDigits: '',
      identifierForLogin: raw,
    };
  }
  const compact = raw.replace(/[\s\-().]/g, '');
  const rawDigits = compact.replace(/\D/g, '');
  if (rawDigits.length < 8) {
    return {
      isPhone: false,
      canonicalPhone: '',
      lookupPhoneDigits: '',
      identifierForLogin: raw,
    };
  }
  const normalized = normalizeKinshasaPhone(compact);
  if (normalized.length < 8) {
    return {
      isPhone: false,
      canonicalPhone: '',
      lookupPhoneDigits: '',
      identifierForLogin: raw,
    };
  }
  const canonicalPhone = normalized.length >= 9 ? `+${normalized}` : compact;
  return {
    isPhone: true,
    canonicalPhone,
    lookupPhoneDigits: normalized,
    identifierForLogin: canonicalPhone,
  };
}

