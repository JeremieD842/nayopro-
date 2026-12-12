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
    tx(
      lang,
      'ABONNEMENT : Catégorie A = 1S (1 Semaine) | Catégorie B = 15 JRS (15 Jours) | Catégorie C = 1 MOIS (1 Mois)',
      'ABONNEMENT : Katégorie A = 1S (Poso 1) | Katégorie B = 15 JRS (Mikolo 15) | Katégorie C = 1 MOIS (Sanza 1)',
      'SUBSCRIPTION: Category A = 1W (1 Week) | Category B = 15 DAYS (15 Days) | Category C = 1 MONTH (1 Month)'
    ),
    tx(
      lang,
      `EXPERT : Catégorie A = 1S = ${formatSpaced(priceExpertA)} CDF | Catégorie B = 15 JRS = ${formatSpaced(priceExpertB)} CDF | Catégorie C = 1 MOIS = ${formatSpaced(priceExpertC)} CDF`,
      `EXPERT : Katégorie A = 1S = ${formatSpaced(priceExpertA)} CDF | Katégorie B = 15 JRS = ${formatSpaced(priceExpertB)} CDF | Katégorie C = 1 MOIS = ${formatSpaced(priceExpertC)} CDF`,
      `EXPERT: Category A = 1W = ${formatSpaced(priceExpertA)} CDF | Category B = 15 DAYS = ${formatSpaced(priceExpertB)} CDF | Category C = 1 MO = ${formatSpaced(priceExpertC)} CDF`
    ),
    tx(
      lang,
      `VENDEUR : Catégorie A = 1S = ${formatSpaced(priceVendeurA)} CDF | Catégorie B = 15 JRS = ${formatSpaced(priceVendeurB)} CDF | Catégorie C = 1 MOIS = ${formatSpaced(priceVendeurC)} CDF`,
      `MOTEKISI : Katégorie A = 1S = ${formatSpaced(priceVendeurA)} CDF | Katégorie B = 15 JRS = ${formatSpaced(priceVendeurB)} CDF | Katégorie C = 1 MOIS = ${formatSpaced(priceVendeurC)} CDF`,
      `SELLER: Category A = 1W = ${formatSpaced(priceVendeurA)} CDF | Category B = 15 DAYS = ${formatSpaced(priceVendeurB)} CDF | Category C = 1 MO = ${formatSpaced(priceVendeurC)} CDF`
    ),
    tx(
      lang,
      `FOURNISSEUR : Catégorie A = 1S = ${formatSpaced(priceFournA)} CDF | Catégorie B = 15 JRS = ${formatSpaced(priceFournB)} CDF | Catégorie C = 1 MOIS = ${formatSpaced(priceFournC)} CDF`,
      `FOURNISSEUR : Katégorie A = 1S = ${formatSpaced(priceFournA)} CDF | Katégorie B = 15 JRS = ${formatSpaced(priceFournB)} CDF | Katégorie C = 1 MOIS = ${formatSpaced(priceFournC)} CDF`,
      `SUPPLIER: Category A = 1W = ${formatSpaced(priceFournA)} CDF | Category B = 15 DAYS = ${formatSpaced(priceFournB)} CDF | Category C = 1 MO = ${formatSpaced(priceFournC)} CDF`
    ),
    tx(
      lang,
      `ENTREPRISE : Catégorie A = 1S = ${formatSpaced(priceEntA)} CDF | Catégorie B = 15 JRS = ${formatSpaced(priceEntB)} CDF | Catégorie C = 1 MOIS = ${formatSpaced(priceEntC)} CDF`,
      `ENTREPRISE : Katégorie A = 1S = ${formatSpaced(priceEntA)} CDF | Katégorie B = 15 JRS = ${formatSpaced(priceEntB)} CDF | Katégorie C = 1 MOIS = ${formatSpaced(priceEntC)} CDF`,
      `COMPANY: Category A = 1W = ${formatSpaced(priceEntA)} CDF | Category B = 15 DAYS = ${formatSpaced(priceEntB)} CDF | Category C = 1 MO = ${formatSpaced(priceEntC)} CDF`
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
