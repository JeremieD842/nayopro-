import type {
  AccountCategory,
  AppLanguage,
  AppSettingsConfig,
  CategoryPriceMatrix,
  CurrencyCode,
  ExchangeRates,
  PaymentNumberEntry,
  PaymentOperator,
  SubscriptionCategoryCode,
  SubscriptionConfig,
} from '../types.ts';

export const DEFAULT_MAX_PRICE_FILTER = 15000;

export const DEFAULT_EXCHANGE_RATES: ExchangeRates = {
  usdToCdf: 2300,
  eurToCdf: 2650,
};

export interface SubscriptionCategoryMeta {
  code: SubscriptionCategoryCode;
  shortCode: string;
  shortLabel: string;
  fullLabel: string;
  durationDays: number;
  durationLabelFr: string;
  durationLabelLn: string;
  durationLabelEn: string;
}

export const SUBSCRIPTION_CATEGORIES: Record<SubscriptionCategoryCode, SubscriptionCategoryMeta> = {
  A: {
    code: 'A',
    shortCode: '1S',
    shortLabel: 'Catégorie A = 1S',
    fullLabel: 'Catégorie A = 1S (1 Semaine)',
    durationDays: 7,
    durationLabelFr: '1 Semaine (7 Jours)',
    durationLabelLn: 'Pɔsɔ 1 (Mikolo 7)',
    durationLabelEn: '1 Week (7 Days)',
  },
  B: {
    code: 'B',
    shortCode: '15 JRS',
    shortLabel: 'Catégorie B = 15 JRS',
    fullLabel: 'Catégorie B = 15 JRS (15 Jours)',
    durationDays: 15,
    durationLabelFr: '15 Jours (2 Semaines)',
    durationLabelLn: 'Mikolo 15 (Bapɔsɔ 2)',
    durationLabelEn: '15 Days (2 Weeks)',
  },
  C: {
    code: 'C',
    shortCode: '1 MOIS',
    shortLabel: 'Catégorie C = 1 MOIS',
    fullLabel: 'Catégorie C = 1 MOIS (1 Mois)',
    durationDays: 30,
    durationLabelFr: '1 Mois (30 Jours)',
    durationLabelLn: 'Sanza 1 (Mikolo 30)',
    durationLabelEn: '1 Month (30 Days)',
  },
};

export const CATEGORY_CODES: SubscriptionCategoryCode[] = ['A', 'B', 'C'];

export const DEFAULT_CATEGORY_PRICING: CategoryPriceMatrix = {
  EXPERT: { A: 3000, B: 6000, C: 10000 },
  VENDEUR: { A: 3000, B: 6000, C: 10000 },
  FOURNISSEUR: { A: 5000, B: 9000, C: 15000 },
  ENTREPRISE: { A: 8000, B: 15000, C: 25000 },
};

export const DEFAULT_PAYMENT_NUMBERS: PaymentNumberEntry[] = [
  {
    id: 'paynum-mpesa',
    operator: 'M-Pesa',
    label: 'Vodacom M-Pesa',
    phone: '+243 82 13 38 794',
    acceptedName: 'GADI EZRA',
    enabled: true,
    order: 1,
  },
  {
    id: 'paynum-orange',
    operator: 'Orange Money',
    label: 'Orange Money',
    phone: '+243 85 35 96 856',
    acceptedName: 'Jérémie DIMBELE Lukau',
    enabled: true,
    order: 2,
  },
  {
    id: 'paynum-airtel',
    operator: 'Airtel Money',
    label: 'Airtel Money',
    phone: '',
    acceptedName: '',
    enabled: false,
    order: 3,
  },
];

export const DEFAULT_SUBSCRIPTION_PRICING = {
  priceExpertCdf: 10000,
  priceVendeurCdf: 10000,
  priceFournisseurCdf: 15000,
  priceEntrepriseCdf: 25000,
  categoryPricing: DEFAULT_CATEGORY_PRICING,
  paymentNumbers: DEFAULT_PAYMENT_NUMBERS,
  mpesaNumber: '+243 82 13 38 794',
  mpesaName: 'GADI EZRA',
  freeUntilJanuary: true,
  durationDays: 30,
} as const;

export function sanitizeCategoryPricing(
  raw?: unknown,
  fallbackMonthly?: {
    EXPERT?: number;
    VENDEUR?: number;
    FOURNISSEUR?: number;
    ENTREPRISE?: number;
  }
): CategoryPriceMatrix {
  const categories: AccountCategory[] = ['EXPERT', 'VENDEUR', 'FOURNISSEUR', 'ENTREPRISE'];
  const rawRecord = (raw && typeof raw === 'object' ? raw : {}) as Partial<
    Record<AccountCategory, Partial<Record<SubscriptionCategoryCode, number>>>
  >;
  const out = {} as CategoryPriceMatrix;
  for (const role of categories) {
    const def = DEFAULT_CATEGORY_PRICING[role];
    const row = rawRecord?.[role];
    const monthlyFallback = fallbackMonthly?.[role];
    const aVal = Number(row?.A ?? def.A);
    const bVal = Number(row?.B ?? def.B);
    const cVal = Number(row?.C ?? monthlyFallback ?? def.C);
    out[role] = {
      A: Number.isFinite(aVal) && aVal >= 500 ? Math.round(aVal) : def.A,
      B: Number.isFinite(bVal) && bVal >= 500 ? Math.round(bVal) : def.B,
      C: Number.isFinite(cVal) && cVal >= 500 ? Math.round(cVal) : def.C,
    };
  }
  return out;
}

export function sanitizePaymentNumbers(raw?: unknown): PaymentNumberEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_PAYMENT_NUMBERS.map((item) => ({ ...item }));
  }
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const op: PaymentNumberEntry['operator'] =
        item.operator === 'Orange Money' || item.operator === 'Airtel Money' ? item.operator : 'M-Pesa';
      const defaultLabel =
        op === 'M-Pesa' ? 'Vodacom M-Pesa' : op === 'Orange Money' ? 'Orange Money' : 'Airtel Money';
      const phone = String(item.phone || item.phoneNumber || '').trim();
      const acceptedName = String(item.acceptedName || '').trim();
      return {
        id: String(item.id || `paynum-${idx + 1}`),
        operator: op,
        label: String(item.label || defaultLabel).trim() || defaultLabel,
        phone,
        acceptedName,
        enabled: typeof item.enabled === 'boolean' ? item.enabled : Boolean(phone),
        order: typeof item.order === 'number' ? item.order : idx + 1,
      };
    })
    .sort((a, b) => a.order - b.order);
}

export function resolveSubscriptionConfig(
  cfg?: SubscriptionConfig | null,
  appSettings?: AppSettingsConfig | null
): Required<SubscriptionConfig> {
  const fallbackMonthly = {
    EXPERT: Number(appSettings?.priceExpertCdf ?? cfg?.priceExpertCdf ?? cfg?.monthlyPriceCdf ?? DEFAULT_SUBSCRIPTION_PRICING.priceExpertCdf),
    VENDEUR: Number(appSettings?.priceVendeurCdf ?? cfg?.priceVendeurCdf ?? DEFAULT_SUBSCRIPTION_PRICING.priceVendeurCdf),
    FOURNISSEUR: Number(appSettings?.priceFournisseurCdf ?? cfg?.priceFournisseurCdf ?? DEFAULT_SUBSCRIPTION_PRICING.priceFournisseurCdf),
    ENTREPRISE: Number(appSettings?.priceEntrepriseCdf ?? cfg?.priceEntrepriseCdf ?? DEFAULT_SUBSCRIPTION_PRICING.priceEntrepriseCdf),
  };
  const categoryPricing = sanitizeCategoryPricing(
    appSettings?.categoryPricing ?? cfg?.categoryPricing,
    fallbackMonthly
  );
  const paymentNumbers = sanitizePaymentNumbers(appSettings?.paymentNumbers ?? cfg?.paymentNumbers);
  const activeMpesa = paymentNumbers.find((n) => n.operator === 'M-Pesa' && n.phone);
  const mpesaNumber = (appSettings?.mpesaNumber || cfg?.mpesaNumber || activeMpesa?.phone || DEFAULT_SUBSCRIPTION_PRICING.mpesaNumber).trim();
  const mpesaName = (appSettings?.mpesaName || cfg?.mpesaName || activeMpesa?.acceptedName || DEFAULT_SUBSCRIPTION_PRICING.mpesaName).trim();
  const freeUntilJanuary = appSettings?.freeUntilJanuary ?? cfg?.freeUntilJanuary ?? DEFAULT_SUBSCRIPTION_PRICING.freeUntilJanuary;
  const durationDays = Number(cfg?.durationDays ?? DEFAULT_SUBSCRIPTION_PRICING.durationDays) || 30;
  return {
    monthlyPriceCdf: categoryPricing.EXPERT.C,
    durationDays,
    priceExpertCdf: categoryPricing.EXPERT.C,
    priceVendeurCdf: categoryPricing.VENDEUR.C,
    priceFournisseurCdf: categoryPricing.FOURNISSEUR.C,
    priceEntrepriseCdf: categoryPricing.ENTREPRISE.C,
    categoryPricing,
    paymentNumbers,
    mpesaNumber,
    mpesaName,
    freeUntilJanuary,
  };
}

export function resolvePaymentNumbers(
  cfg?: SubscriptionConfig | null,
  appSettings?: AppSettingsConfig | null
): PaymentNumberEntry[] {
  return resolveSubscriptionConfig(cfg, appSettings).paymentNumbers;
}

export function getSubscriptionPriceForCategory(
  cfg: SubscriptionConfig | null | undefined,
  category?: AccountCategory | null,
  appSettings?: AppSettingsConfig | null,
  subCat: SubscriptionCategoryCode = 'C'
): number {
  const resolved = resolveSubscriptionConfig(cfg, appSettings);
  const role: AccountCategory =
    category === 'VENDEUR' || category === 'FOURNISSEUR' || category === 'ENTREPRISE' ? category : 'EXPERT';
  const catCode: SubscriptionCategoryCode = subCat === 'A' || subCat === 'B' ? subCat : 'C';
  return resolved.categoryPricing[role][catCode];
}

export function getCategoryPriceForProfile(
  cfg: SubscriptionConfig | null | undefined,
  category?: AccountCategory | null,
  subCat: SubscriptionCategoryCode = 'C',
  appSettings?: AppSettingsConfig | null
): number {
  return getSubscriptionPriceForCategory(cfg, category, appSettings, subCat);
}

export function findCategoryForAmount(
  cfg: SubscriptionConfig | null | undefined,
  category: AccountCategory | null | undefined,
  paidAmountCdf: number,
  appSettings?: AppSettingsConfig | null
): SubscriptionCategoryCode | null {
  if (!Number.isFinite(paidAmountCdf) || paidAmountCdf <= 0) return null;
  const rounded = Math.round(paidAmountCdf);
  const resolved = resolveSubscriptionConfig(cfg, appSettings);
  const role: AccountCategory =
    category === 'VENDEUR' || category === 'FOURNISSEUR' || category === 'ENTREPRISE' ? category : 'EXPERT';
  for (const code of CATEGORY_CODES) {
    if (resolved.categoryPricing[role][code] === rounded) {
      return code;
    }
  }
  return null;
}

export function normalizePhoneDigits(phone?: string | null): string {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('243')) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `243${digits.slice(1)}`;
  if (digits.length === 9) return `243${digits}`;
  return digits;
}

export function normalizeRefKey(rawRef: string): string {
  return String(rawRef || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9._-]/g, '');
}

export function validateOperatorReferenceFormat(
  operator: PaymentOperator | string,
  rawRef: string
): { valid: boolean; normalized: string; expectedHint: string } {
  const cleaned = String(rawRef || '').trim().toUpperCase().replace(/\s+/g, '');
  if (operator === 'M-Pesa') {
    // Format SMS Vodacom M-Pesa ex: DL156RYIX6L
    const ok = /^[A-Z0-9]{8,16}$/.test(cleaned) && /[A-Z]/.test(cleaned) && /\d/.test(cleaned);
    return {
      valid: ok,
      normalized: cleaned,
      expectedHint: 'Ex. DL156RYIX6L (8–16 caractères alphanumériques SMS Vodacom M-Pesa)',
    };
  }
  if (operator === 'Orange Money') {
    // Format SMS Orange Money ex: CI261127.1905.C24032
    const ok = /^[A-Z]{2}\d{6}\.\d{4}\.[A-Z]\d{4,6}$/.test(cleaned);
    return {
      valid: ok,
      normalized: cleaned,
      expectedHint: 'Ex. CI261127.1905.C24032 (Format Ref SMS Orange Money)',
    };
  }
  if (operator === 'Airtel Money') {
    // Format SMS Airtel Money ex: CI261201.1003.B28614
    const ok = /^[A-Z]{2}\d{6}\.\d{4}\.[A-Z]\d{4,6}$/.test(cleaned);
    return {
      valid: ok,
      normalized: cleaned,
      expectedHint: 'Ex. CI261201.1003.B28614 (Format TID SMS Airtel Money)',
    };
  }
  return {
    valid: cleaned.length >= 6,
    normalized: cleaned,
    expectedHint: 'Minimum 6 caractères',
  };
}

export function matchesOfficialRecipient(
  paymentNumbers: PaymentNumberEntry[],
  operator: string,
  recipientPhoneInput?: string,
  recipientNameInput?: string
): { ok: boolean; matched?: PaymentNumberEntry; expectedList: PaymentNumberEntry[] } {
  const activeList = paymentNumbers.filter((p) => p.enabled && p.phone.trim().length > 0);
  const forOp = activeList.filter((p) => p.operator === operator);
  const expectedList = forOp.length > 0 ? forOp : activeList;
  const inputDigits = normalizePhoneDigits(recipientPhoneInput);
  const inputNameNorm = String(recipientNameInput || '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  for (const item of expectedList) {
    const officialDigits = normalizePhoneDigits(item.phone);
    const officialNameNorm = item.acceptedName
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');
    const phoneMatch = Boolean(inputDigits && officialDigits && inputDigits === officialDigits);
    const nameMatch =
      !inputNameNorm ||
      !officialNameNorm ||
      officialNameNorm.includes(inputNameNorm) ||
      inputNameNorm.includes(officialNameNorm);
    if (phoneMatch && nameMatch) {
      return { ok: true, matched: item, expectedList };
    }
  }
  return { ok: false, expectedList };
}

export function formatDateTimeExactCongo(
  iso?: string | null,
  lang: AppLanguage = 'fr'
): { date: string; time: string; full: string } {
  if (!iso) return { date: '—', time: '—', full: '—' };
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '—', time: '—', full: '—' };
  const locale = lang === 'en' ? 'en-GB' : 'fr-FR';
  const date = d.toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
  const time = d.toLocaleTimeString(locale, {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  return { date, time, full: `${date} à ${time}` };
}

export function computeRemainingCountdown(
  endIso?: string | null,
  lang: AppLanguage = 'fr'
): { expired: boolean; days: number; hours: number; minutes: number; totalHours: number; text: string } {
  if (!endIso) {
    return { expired: false, days: 0, hours: 0, minutes: 0, totalHours: 0, text: '—' };
  }
  const diffMs = Date.parse(endIso) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) {
    return {
      expired: true,
      days: 0,
      hours: 0,
      minutes: 0,
      totalHours: 0,
      text: lang === 'en' ? '0 days / 0 hours' : lang === 'ln' ? 'Mikolo 0 / Ngonga 0' : '0 jours / 0 heures',
    };
  }
  const totalHours = Math.floor(diffMs / 3600000);
  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;
  const minutes = Math.floor((diffMs % 3600000) / 60000);
  const text =
    lang === 'en'
      ? `${days} days / ${hours} hours`
      : lang === 'ln'
        ? `Mikolo ${days} / Ngonga ${hours}`
        : `${days} JOURS / ${hours} HEURES`;
  return { expired: false, days, hours, minutes, totalHours, text };
}

export const MOBILE_OPERATORS: PaymentOperator[] = ['Orange Money', 'Airtel Money', 'M-Pesa'];
export const ALL_STANDARD_OPERATORS: PaymentOperator[] = [
  'Orange Money',
  'Airtel Money',
  'M-Pesa',
];
export const EURO_OPERATORS: PaymentOperator[] = [
  'Transfert Bancaire',
  'Western Union',
  'MoneyGram',
];

export function getOperatorsForCurrency(currency: CurrencyCode): PaymentOperator[] {
  return currency === 'EUR' ? EURO_OPERATORS : ALL_STANDARD_OPERATORS;
}

export function formatDots(n: number): string {
  const rounded = Math.round(Number.isFinite(n) ? n : 0);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatSpaced(n: number): string {
  return formatDots(n);
}

export function convertFromCdf(
  amountCdf: number,
  currency: CurrencyCode,
  rates: ExchangeRates = DEFAULT_EXCHANGE_RATES
): number {
  if (!Number.isFinite(amountCdf) || amountCdf <= 0) return 0;
  if (currency === 'CDF') return Math.round(amountCdf);
  if (currency === 'USD') {
    const rate = rates.usdToCdf > 0 ? rates.usdToCdf : DEFAULT_EXCHANGE_RATES.usdToCdf;
    return Math.max(1, Math.round(amountCdf / rate));
  }
  const rate = rates.eurToCdf > 0 ? rates.eurToCdf : DEFAULT_EXCHANGE_RATES.eurToCdf;
  return Math.max(1, Math.round(amountCdf / rate));
}

export function formatSingleCurrency(amount: number, currency: CurrencyCode): string {
  const formatted = formatDots(amount);
  if (currency === 'CDF') return `${formatted} CDF`;
  if (currency === 'USD') return `${formatted} $`;
  return `${formatted} €`;
}

export function formatPriceInCurrency(
  amountCdf: number,
  currency: CurrencyCode,
  rates: ExchangeRates = DEFAULT_EXCHANGE_RATES
): string {
  return formatSingleCurrency(convertFromCdf(amountCdf, currency, rates), currency);
}

export function formatAllThreeCurrencies(
  amountCdf: number,
  rates: ExchangeRates = DEFAULT_EXCHANGE_RATES
): string {
  const cdf = formatPriceInCurrency(amountCdf, 'CDF', rates);
  const usd = formatPriceInCurrency(amountCdf, 'USD', rates);
  const eur = formatPriceInCurrency(amountCdf, 'EUR', rates);
  return `${cdf} / ${usd} / ${eur}`;
}

export function extractCdfFromLabel(label?: string | null): number | null {
  if (!label) return null;
  const match = label.match(/(\d[\d\s.,]*)\s*CDF/i);
  if (!match) return null;
  const digits = match[1].replace(/[^\d]/g, '');
  const val = Number(digits);
  return Number.isFinite(val) && val > 0 ? val : null;
}
