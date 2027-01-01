import type { AccountCategory, ExchangeRates, SubscriptionCategoryCode } from '../src/types.ts';

export type StripeCardCurrency = 'USD' | 'EUR';
export type StripePlanId = '1J' | '4J' | '1S' | '1M';

export interface StripePlanMeta {
  id: StripePlanId;
  label: string;
  shortLabel: string;
  durationHours: number;
  durationDays: number;
  categoryCode: SubscriptionCategoryCode;
}

export const STRIPE_SUBSCRIPTION_PLANS: Record<StripePlanId, StripePlanMeta> = {
  '1J': {
    id: '1J',
    label: 'Abonnement 1 Jour (24 heures)',
    shortLabel: '1 Jour · 24h',
    durationHours: 24,
    durationDays: 1,
    categoryCode: 'A',
  },
  '4J': {
    id: '4J',
    label: 'Abonnement 4 Jours',
    shortLabel: '4 Jours · 96h',
    durationHours: 96,
    durationDays: 4,
    categoryCode: 'A',
  },
  '1S': {
    id: '1S',
    label: 'Abonnement 1 Semaine (7 Jours)',
    shortLabel: '1 Semaine · 7 Jours',
    durationHours: 168,
    durationDays: 7,
    categoryCode: 'A',
  },
  '1M': {
    id: '1M',
    label: 'Abonnement 1 Mois (30 Jours)',
    shortLabel: '1 Mois · 30 Jours',
    durationHours: 720,
    durationDays: 30,
    categoryCode: 'C',
  },
};

export const STRIPE_DEFAULT_FOUR_PLAN_PRICING: Record<
  AccountCategory,
  Record<StripePlanId, number>
> = {
  EXPERT: { '1J': 500, '4J': 1500, '1S': 3000, '1M': 10000 },
  VENDEUR: { '1J': 500, '4J': 1500, '1S': 3000, '1M': 10000 },
  FOURNISSEUR: { '1J': 1000, '4J': 2500, '1S': 5000, '1M': 15000 },
  ENTREPRISE: { '1J': 1500, '4J': 4000, '1S': 8000, '1M': 25000 },
};

export const STRIPE_MIN_UNIT_AMOUNT_CENTS = 50;

export function normalizeStripeCurrency(raw: unknown): StripeCardCurrency | null {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'USD' || upper === 'EUR') return upper;
  return null;
}

export function normalizeStripePlanId(raw: unknown): StripePlanId | null {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === '1J' || upper === '4J' || upper === '1S' || upper === '1M') return upper;
  return null;
}

export function normalizeStripeAccountCategory(raw: unknown): AccountCategory {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'ENTREPRISE' || upper === 'FOURNISSEUR' || upper === 'VENDEUR' || upper === 'EXPERT') {
    return upper;
  }
  return 'EXPERT';
}

export function computeStripePlanPricing(params: {
  accountCategory: AccountCategory;
  planId: StripePlanId;
  currency: StripeCardCurrency;
  rates?: Pick<ExchangeRates, 'usdToCdf' | 'eurToCdf'> | null;
  customPriceCdf?: number | null;
}): {
  plan: StripePlanMeta;
  accountCategory: AccountCategory;
  currency: StripeCardCurrency;
  amountCdf: number;
  unitAmountCents: number;
  majorAmount: number;
  formattedAmount: string;
  rateUsed: number;
} {
  const accountCategory = normalizeStripeAccountCategory(params.accountCategory);
  const plan = STRIPE_SUBSCRIPTION_PLANS[params.planId] || STRIPE_SUBSCRIPTION_PLANS['1S'];
  const baseCdf =
    typeof params.customPriceCdf === 'number' && Number.isFinite(params.customPriceCdf) && params.customPriceCdf > 0
      ? Math.round(params.customPriceCdf)
      : STRIPE_DEFAULT_FOUR_PLAN_PRICING[accountCategory][plan.id];

  const usdRate =
    typeof params.rates?.usdToCdf === 'number' && Number.isFinite(params.rates.usdToCdf) && params.rates.usdToCdf > 0
      ? params.rates.usdToCdf
      : 2300;
  const eurRate =
    typeof params.rates?.eurToCdf === 'number' && Number.isFinite(params.rates.eurToCdf) && params.rates.eurToCdf > 0
      ? params.rates.eurToCdf
      : 2650;

  const rateUsed = params.currency === 'EUR' ? eurRate : usdRate;
  const rawCents = Math.round((baseCdf / rateUsed) * 100);
  const unitAmountCents = Math.max(STRIPE_MIN_UNIT_AMOUNT_CENTS, rawCents);
  const majorAmount = unitAmountCents / 100;
  const formattedAmount =
    params.currency === 'EUR'
      ? `${majorAmount.toFixed(2)} EUR`
      : `$${majorAmount.toFixed(2)} USD`;

  return {
    plan,
    accountCategory,
    currency: params.currency,
    amountCdf: baseCdf,
    unitAmountCents,
    majorAmount,
    formattedAmount,
    rateUsed,
  };
}
