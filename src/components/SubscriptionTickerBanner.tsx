import React from 'react';
import { Sparkles } from 'lucide-react';
import {
  formatSpaced,
  resolveSubscriptionConfig,
  useCurrency,
} from '../lib/currency.tsx';
import {
  getCategoryPriceForProfile,
  resolvePaymentNumbers,
  sanitizePaymentNumbers,
} from '../lib/currencyMath.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { getFourPlanPrice, SUBSCRIPTION_PLANS } from '../lib/subscriptionSystem.ts';
import type { AppSettingsConfig, PaymentNumberEntry, SubscriptionConfig } from '../types.ts';

interface SubscriptionTickerBannerProps {
  subscriptionConfig: SubscriptionConfig;
  appSettings?: AppSettingsConfig | null;
  paymentNumbers?: PaymentNumberEntry[];
  onOpenSubscription?: () => void;
  globalMessage?: { title: string; subtitle: string; enabled: boolean };
}

export const SubscriptionTickerBanner: React.FC<SubscriptionTickerBannerProps> = ({
  subscriptionConfig,
  appSettings,
  paymentNumbers,
  onOpenSubscription,
  globalMessage,
}) => {
  const { lang } = useLanguage();
  const { rates } = useCurrency();
  const cfg = resolveSubscriptionConfig(subscriptionConfig, appSettings);
  const activeNumbers =
    paymentNumbers && paymentNumbers.length > 0
      ? sanitizePaymentNumbers(paymentNumbers)
      : resolvePaymentNumbers(cfg, appSettings);

  const priceExpertA = getCategoryPriceForProfile(cfg, 'EXPERT', 'A', appSettings);
  const priceExpertB = getCategoryPriceForProfile(cfg, 'EXPERT', 'B', appSettings);
  const priceExpertC = getCategoryPriceForProfile(cfg, 'EXPERT', 'C', appSettings);

  const priceVendeurA = getCategoryPriceForProfile(cfg, 'VENDEUR', 'A', appSettings);
  const priceVendeurB = getCategoryPriceForProfile(cfg, 'VENDEUR', 'B', appSettings);
  const priceVendeurC = getCategoryPriceForProfile(cfg, 'VENDEUR', 'C', appSettings);

  const priceFournA = getCategoryPriceForProfile(cfg, 'FOURNISSEUR', 'A', appSettings);
  const priceFournB = getCategoryPriceForProfile(cfg, 'FOURNISSEUR', 'B', appSettings);
  const priceFournC = getCategoryPriceForProfile(cfg, 'FOURNISSEUR', 'C', appSettings);

  const priceEntA = getCategoryPriceForProfile(cfg, 'ENTREPRISE', 'A', appSettings);
  const priceEntB = getCategoryPriceForProfile(cfg, 'ENTREPRISE', 'B', appSettings);
  const priceEntC = getCategoryPriceForProfile(cfg, 'ENTREPRISE', 'C', appSettings);

  const numbersString = activeNumbers
    .filter((n) => n.enabled && n.phone.trim().length > 0)
    .map((n) => `${n.label || n.operator} : ${n.phone}${n.acceptedName ? ` (${n.acceptedName})` : ''}`)
    .join(' | ');

  const items: string[] = [
    `NOUVEL ABONNEMENT NAYO PRO : ${SUBSCRIPTION_PLANS.map((p) => `${p.shortLabel} = ${formatSpaced(getFourPlanPrice('EXPERT', p.id))} CDF`).join(' | ')} (PawaPay N°1 · Secours Manuel M-Pesa/Orange/Airtel)`,
    `EXPERT / VENDEUR : 1 Jour (24h) = ${formatSpaced(getFourPlanPrice('EXPERT', '1J'))} CDF | 4 Jours = ${formatSpaced(getFourPlanPrice('EXPERT', '4J'))} CDF | 1 Semaine (7J) = ${formatSpaced(getFourPlanPrice('EXPERT', '1S'))} CDF | 1 Mois (30J) = ${formatSpaced(getFourPlanPrice('EXPERT', '1M'))} CDF`,
    `FOURNISSEUR : 1 Jour (24h) = ${formatSpaced(getFourPlanPrice('FOURNISSEUR', '1J'))} CDF | 4 Jours = ${formatSpaced(getFourPlanPrice('FOURNISSEUR', '4J'))} CDF | 1 Semaine (7J) = ${formatSpaced(getFourPlanPrice('FOURNISSEUR', '1S'))} CDF | 1 Mois (30J) = ${formatSpaced(getFourPlanPrice('FOURNISSEUR', '1M'))} CDF`,
    `ENTREPRISE : 1 Jour (24h) = ${formatSpaced(getFourPlanPrice('ENTREPRISE', '1J'))} CDF | 4 Jours = ${formatSpaced(getFourPlanPrice('ENTREPRISE', '4J'))} CDF | 1 Semaine (7J) = ${formatSpaced(getFourPlanPrice('ENTREPRISE', '1S'))} CDF | 1 Mois (30J) = ${formatSpaced(getFourPlanPrice('ENTREPRISE', '1M'))} CDF`,
    tx(
      lang,
      `EXPERT (A/B/C) : A=1S=${formatSpaced(priceExpertA)} CDF | B=15J=${formatSpaced(priceExpertB)} CDF | C=1M=${formatSpaced(priceExpertC)} CDF`,
      `EXPERT : A=1S=${formatSpaced(priceExpertA)} CDF | B=15J=${formatSpaced(priceExpertB)} CDF | C=1M=${formatSpaced(priceExpertC)} CDF`,
      `EXPERT: A=1W=${formatSpaced(priceExpertA)} CDF | B=15D=${formatSpaced(priceExpertB)} CDF | C=1M=${formatSpaced(priceExpertC)} CDF`
    ),
    tx(
      lang,
      `VENDEUR : A=1S=${formatSpaced(priceVendeurA)} CDF | B=15J=${formatSpaced(priceVendeurB)} CDF | C=1M=${formatSpaced(priceVendeurC)} CDF`,
      `MOTEKISI : A=1S=${formatSpaced(priceVendeurA)} CDF | B=15J=${formatSpaced(priceVendeurB)} CDF | C=1M=${formatSpaced(priceVendeurC)} CDF`,
      `SELLER: A=1W=${formatSpaced(priceVendeurA)} CDF | B=15D=${formatSpaced(priceVendeurB)} CDF | C=1M=${formatSpaced(priceVendeurC)} CDF`
    ),
    tx(
      lang,
      `FOURNISSEUR : A=1S=${formatSpaced(priceFournA)} CDF | B=15J=${formatSpaced(priceFournB)} CDF | C=1M=${formatSpaced(priceFournC)} CDF`,
      `FOURNISSEUR : A=1S=${formatSpaced(priceFournA)} CDF | B=15J=${formatSpaced(priceFournB)} CDF | C=1M=${formatSpaced(priceFournC)} CDF`,
      `SUPPLIER: A=1W=${formatSpaced(priceFournA)} CDF | B=15D=${formatSpaced(priceFournB)} CDF | C=1M=${formatSpaced(priceFournC)} CDF`
    ),
    tx(
      lang,
      `ENTREPRISE : A=1S=${formatSpaced(priceEntA)} CDF | B=15J=${formatSpaced(priceEntB)} CDF | C=1M=${formatSpaced(priceEntC)} CDF`,
      `ENTREPRISE : A=1S=${formatSpaced(priceEntA)} CDF | B=15J=${formatSpaced(priceEntB)} CDF | C=1M=${formatSpaced(priceEntC)} CDF`,
      `COMPANY: A=1W=${formatSpaced(priceEntA)} CDF | B=15D=${formatSpaced(priceEntB)} CDF | C=1M=${formatSpaced(priceEntC)} CDF`
    ),
    tx(
      lang,
      `PAYEZ NAYO PRO - ${numbersString || 'Vodacom M-Pesa : +243 82 13 38 794 (GADI EZRA) | Orange Money : +243 85 35 96 856 (Jérémie DIMBELE Lukau)'} - Paiement en Francs Congolais uniquement`,
      `FUTA NAYO PRO - ${numbersString || 'Vodacom M-Pesa : +243 82 13 38 794 (GADI EZRA) | Orange Money : +243 85 35 96 856 (Jérémie DIMBELE Lukau)'} - Lifuti na Franc Congolais kaka`,
      `PAY NAYO PRO - ${numbersString || 'Vodacom M-Pesa: +243 82 13 38 794 (GADI EZRA) | Orange Money: +243 85 35 96 856 (Jérémie DIMBELE Lukau)'} - Congolese Francs payment only`
    ),
    ...(globalMessage?.enabled !== false
      ? [
          tx(
            lang,
            globalMessage?.subtitle || 'Inscription gratuite - Abonnement payant à partir de Janvier',
            globalMessage?.subtitle || 'Bokomi ofele - Abonnement ya kofuta ekobanda na Janvier',
            globalMessage?.subtitle || 'Free registration - Paid subscription starts in January'
          ),
        ]
      : []),
    tx(
      lang,
      `TAUX DU JOUR : 1$ = ${formatSpaced(rates.usdToCdf)} CDF | 1€ = ${formatSpaced(rates.eurToCdf)} CDF`,
      `TAUX YA LELO : 1$ = ${formatSpaced(rates.usdToCdf)} CDF | 1€ = ${formatSpaced(rates.eurToCdf)} CDF`,
      `TODAY'S RATES: $1 = ${formatSpaced(rates.usdToCdf)} CDF | €1 = ${formatSpaced(rates.eurToCdf)} CDF`
    ),
  ];

  const renderStrip = (keyPrefix: string) => (
    <div className="flex items-center gap-6 pr-8 shrink-0">
      {items.map((text, idx) => (
        <span key={`${keyPrefix}-${idx}`} className="inline-flex items-center gap-2 text-xs font-extrabold whitespace-nowrap">
          <Sparkles className="w-3.5 h-3.5 text-[#FFC107] shrink-0" />
          <span>{text}</span>
        </span>
      ))}
    </div>
  );

  return (
    <div
      className="bg-[#071A3E] text-white border-b border-[#00C2A8]/40 overflow-hidden select-none"
      role="region"
      aria-label={tx(lang, 'Informations tarifs et taux du jour', 'Bansango ya ntalo mpe taux ya lelo', 'Daily rates and subscription pricing')}
    >
      <div className="max-w-7xl mx-auto flex items-center">
        <button
          type="button"
          onClick={onOpenSubscription}
          className="flex-1 overflow-hidden py-2 text-left cursor-pointer focus:outline-none"
        >
          <div className="animate-nayo-marquee flex items-center text-slate-100">
            {renderStrip('a')}
            {renderStrip('b')}
          </div>
        </button>
      </div>
    </div>
  );
};
