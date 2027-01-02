import React from 'react';
import { Sparkles } from 'lucide-react';
import {
  formatPriceInCurrency,
  formatSpaced,
  resolveSubscriptionConfig,
  useCurrency,
} from '../lib/currency.tsx';
import {
  getCategoryPriceForProfile,
  resolvePaymentNumbers,
  sanitizePaymentNumbers,
} from '../lib/currencyMath.ts';
import { DEFAULT_PUB_ZONE_PRICING } from '../lib/firestoreSync.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import type {
  AppSettingsConfig,
  BillboardZonePricing,
  PaymentNumberEntry,
  SubscriptionConfig,
} from '../types.ts';

interface SubscriptionTickerBannerProps {
  subscriptionConfig: SubscriptionConfig;
  appSettings?: AppSettingsConfig | null;
  adZonePricing?: BillboardZonePricing | null;
  paymentNumbers?: PaymentNumberEntry[];
  onOpenSubscription?: (opts?: {
    category?: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE';
    tier?: 'A' | 'B' | 'C';
  }) => void;
  onOpenPubs?: () => void;
  onOpenBibliotheque?: () => void;
  onOpenMarket?: () => void;
  globalMessage?: { title: string; subtitle: string; enabled: boolean };
  latestBroadcast?: string;
}

interface TickerEntry {
  key: string;
  text: string;
  onClick?: () => void;
  title?: string;
}

export const SubscriptionTickerBanner: React.FC<SubscriptionTickerBannerProps> = ({
  subscriptionConfig,
  appSettings,
  adZonePricing,
  paymentNumbers,
  onOpenSubscription,
  onOpenPubs,
  onOpenBibliotheque,
  onOpenMarket,
  globalMessage,
  latestBroadcast,
}) => {
  const { lang } = useLanguage();
  const { rates } = useCurrency();
  const cfg = resolveSubscriptionConfig(subscriptionConfig, appSettings);
  const activeNumbers =
    paymentNumbers && paymentNumbers.length > 0
      ? sanitizePaymentNumbers(paymentNumbers)
      : resolvePaymentNumbers(cfg, appSettings);

  const fmtCdfUsd = (amountCdf: number): string =>
    `${formatSpaced(amountCdf)} FC (${formatPriceInCurrency(amountCdf, 'USD', rates)})`;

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

  const pubProvinceCdf = Number(
    adZonePricing?.provinceCdf ??
      adZonePricing?.priceProvinceCdf ??
      DEFAULT_PUB_ZONE_PRICING.provinceCdf
  );
  const pubPaysCdf = Number(
    adZonePricing?.paysCdf ??
      adZonePricing?.pricePaysCdf ??
      DEFAULT_PUB_ZONE_PRICING.paysCdf
  );
  const pubIntlCdf = Number(
    adZonePricing?.internationalCdf ??
      adZonePricing?.priceInternationalCdf ??
      DEFAULT_PUB_ZONE_PRICING.internationalCdf
  );

  const numbersString = activeNumbers
    .filter((n) => n.enabled && n.phone.trim().length > 0)
    .map((n) => `${n.label || n.operator} : ${n.phone}${n.acceptedName ? ` (${n.acceptedName})` : ''}`)
    .join(' | ');

  const openSub = (
    category?: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE',
    tier?: 'A' | 'B' | 'C'
  ) => {
    onOpenSubscription?.(category ? { category, tier } : undefined);
  };

  const items: TickerEntry[] = [
    {
      key: 'experts',
      text: tx(
        lang,
        `EXPERTS · Abonnement visibilité : 1S = ${fmtCdfUsd(priceExpertA)} | 15J = ${fmtCdfUsd(priceExpertB)} | 1M = ${fmtCdfUsd(priceExpertC)}`,
        `EXPERTS · Abonnement ya komonana : 1S = ${fmtCdfUsd(priceExpertA)} | 15J = ${fmtCdfUsd(priceExpertB)} | 1M = ${fmtCdfUsd(priceExpertC)}`,
        `EXPERTS · Visibility plan: 1W = ${fmtCdfUsd(priceExpertA)} | 15D = ${fmtCdfUsd(priceExpertB)} | 1M = ${fmtCdfUsd(priceExpertC)}`
      ),
      onClick: () => openSub('EXPERT', 'A'),
      title: tx(lang, 'Ouvrir les abonnements Expert', 'Fungola abonnement Expert', 'Open Expert subscriptions'),
    },
    {
      key: 'vendeurs',
      text: tx(
        lang,
        `VENDEURS · Abonnement boutique : 1S = ${fmtCdfUsd(priceVendeurA)} | 15J = ${fmtCdfUsd(priceVendeurB)} | 1M = ${fmtCdfUsd(priceVendeurC)}`,
        `BATEKISI · Abonnement boutique : 1S = ${fmtCdfUsd(priceVendeurA)} | 15J = ${fmtCdfUsd(priceVendeurB)} | 1M = ${fmtCdfUsd(priceVendeurC)}`,
        `SELLERS · Shop plan: 1W = ${fmtCdfUsd(priceVendeurA)} | 15D = ${fmtCdfUsd(priceVendeurB)} | 1M = ${fmtCdfUsd(priceVendeurC)}`
      ),
      onClick: () => openSub('VENDEUR', 'A'),
      title: tx(lang, 'Ouvrir les abonnements Vendeur', 'Fungola abonnement Motekisi', 'Open Seller subscriptions'),
    },
    {
      key: 'fournisseurs',
      text: tx(
        lang,
        `FOURNISSEURS · Abonnement catalogue : 1S = ${fmtCdfUsd(priceFournA)} | 15J = ${fmtCdfUsd(priceFournB)} | 1M = ${fmtCdfUsd(priceFournC)}`,
        `FOURNISSEURS · Abonnement catalogue : 1S = ${fmtCdfUsd(priceFournA)} | 15J = ${fmtCdfUsd(priceFournB)} | 1M = ${fmtCdfUsd(priceFournC)}`,
        `SUPPLIERS · Catalog plan: 1W = ${fmtCdfUsd(priceFournA)} | 15D = ${fmtCdfUsd(priceFournB)} | 1M = ${fmtCdfUsd(priceFournC)}`
      ),
      onClick: () => openSub('FOURNISSEUR', 'A'),
      title: tx(lang, 'Ouvrir les abonnements Fournisseur', 'Fungola abonnement Fournisseur', 'Open Supplier subscriptions'),
    },
    {
      key: 'entreprises',
      text: tx(
        lang,
        `ENTREPRISES · Abonnement pro : 1S = ${fmtCdfUsd(priceEntA)} | 15J = ${fmtCdfUsd(priceEntB)} | 1M = ${fmtCdfUsd(priceEntC)}`,
        `ENTREPRISES · Abonnement pro : 1S = ${fmtCdfUsd(priceEntA)} | 15J = ${fmtCdfUsd(priceEntB)} | 1M = ${fmtCdfUsd(priceEntC)}`,
        `COMPANIES · Pro plan: 1W = ${fmtCdfUsd(priceEntA)} | 15D = ${fmtCdfUsd(priceEntB)} | 1M = ${fmtCdfUsd(priceEntC)}`
      ),
      onClick: () => openSub('ENTREPRISE', 'A'),
      title: tx(lang, 'Ouvrir les abonnements Entreprise', 'Fungola abonnement Entreprise', 'Open Company subscriptions'),
    },
    {
      key: 'pubs',
      text: tx(
        lang,
        `PANNEAU PUBLICITAIRE · Pubs par zone : Province = ${fmtCdfUsd(pubProvinceCdf)} | Pays = ${fmtCdfUsd(pubPaysCdf)} | International = ${fmtCdfUsd(pubIntlCdf)}`,
        `PANNEAU PUBLICITAIRE · Pub par zone : Province = ${fmtCdfUsd(pubProvinceCdf)} | Mboka = ${fmtCdfUsd(pubPaysCdf)} | International = ${fmtCdfUsd(pubIntlCdf)}`,
        `BILLBOARD · Ads by zone: Province = ${fmtCdfUsd(pubProvinceCdf)} | Country = ${fmtCdfUsd(pubPaysCdf)} | International = ${fmtCdfUsd(pubIntlCdf)}`
      ),
      onClick: onOpenPubs || (() => openSub()),
      title: tx(lang, 'Ouvrir la publication Panneau Publicitaire / Pubs', 'Fungola Panneau Publicitaire / Pubs', 'Open Billboard / Ads'),
    },
    {
      key: 'bibliotheque',
      text: tx(
        lang,
        'BIBLIOTHÈQUE · Acheter ou publier vos livres (prix libre fixé par livre en FC / USD)',
        'BIBLIOTHÈQUE · Somba to bimisa babuku na yo (ntalo ya livre moko na moko na FC / USD)',
        'LIBRARY · Buy or publish your books (price set per book in FC / USD)'
      ),
      onClick: onOpenBibliotheque,
      title: tx(lang, 'Ouvrir la Bibliothèque', 'Fungola Bibliothèque', 'Open Library'),
    },
    {
      key: 'marche',
      text: tx(
        lang,
        'MARCHÉ · Achat & vente de matériaux et produits (prix libre fixé par produit en FC / USD)',
        'ZANDO · Kosomba mpe koteka biloko (ntalo ya eloko moko na moko na FC / USD)',
        'MARKET · Buy & sell materials and products (price set per product in FC / USD)'
      ),
      onClick: onOpenMarket,
      title: tx(lang, 'Ouvrir le Marché', 'Fungola Zando', 'Open Market'),
    },
    {
      key: 'pay',
      text: tx(
        lang,
        `PAYEZ NAYO PRO · ${numbersString || 'Vodacom M-Pesa : +243 82 13 38 794 (GADI EZRA) | Orange Money : +243 85 35 96 856 (Jérémie D.)'}`,
        `FUTA NAYO PRO · ${numbersString || 'Vodacom M-Pesa : +243 82 13 38 794 (GADI EZRA) | Orange Money : +243 85 35 96 856 (Jérémie D.)'}`,
        `PAY NAYO PRO · ${numbersString || 'Vodacom M-Pesa: +243 82 13 38 794 (GADI EZRA) | Orange Money: +243 85 35 96 856 (Jérémie D.)'}`
      ),
      onClick: () => openSub(),
      title: tx(lang, 'Ouvrir la page Abonnement & Paiement', 'Fungola page ya kofuta', 'Open Subscription & Payment'),
    },
    ...(globalMessage?.enabled !== false && globalMessage?.subtitle
      ? [
          {
            key: 'global-msg',
            text: translateDynamicContent(globalMessage.subtitle, lang),
            onClick: () => openSub(),
            title: tx(lang, 'Voir les offres', 'Tala ba offres', 'View plans'),
          },
        ]
      : []),
    ...(latestBroadcast && latestBroadcast.trim().length > 0
      ? [
          {
            key: 'latest-broadcast',
            text: `${tx(lang, 'ANNONCE', 'NSANGO', 'ANNOUNCEMENT', 'TANGAZO')} : ${translateDynamicContent(latestBroadcast.trim(), lang)}`,
            onClick: () => openSub(),
            title: tx(lang, 'Annonce officielle NAYOPRO', 'Nsango ya NAYOPRO', 'Official NAYOPRO announcement'),
          },
        ]
      : []),
    {
      key: 'rates',
      text: tx(
        lang,
        `TAUX DU JOUR : 1 $ = ${formatSpaced(rates.usdToCdf)} FC | 1 € = ${formatSpaced(rates.eurToCdf)} FC`,
        `TAUX YA LELO : 1 $ = ${formatSpaced(rates.usdToCdf)} FC | 1 € = ${formatSpaced(rates.eurToCdf)} FC`,
        `TODAY'S RATES: $1 = ${formatSpaced(rates.usdToCdf)} FC | €1 = ${formatSpaced(rates.eurToCdf)} FC`
      ),
      onClick: () => openSub(),
      title: tx(lang, 'Voir les tarifs convertis', 'Tala ba ntalo', 'View converted prices'),
    },
  ];

  const renderStrip = (keyPrefix: string) => (
    <div className="inline-flex flex-nowrap items-center gap-8 pr-10 shrink-0 w-max">
      {items.map((entry) => (
        <button
          key={`${keyPrefix}-${entry.key}`}
          type="button"
          onClick={entry.onClick}
          title={entry.title}
          className="inline-flex shrink-0 items-center gap-2 text-xs leading-none font-extrabold whitespace-nowrap cursor-pointer hover:text-[#FFC107] hover:underline underline-offset-2 transition-colors focus:outline-none focus:text-[#FFC107]"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#FFC107] shrink-0" />
          <span className="whitespace-nowrap">{entry.text}</span>
          <span aria-hidden="true" className="text-[#00C2A8]/60 pl-4 select-none">•</span>
        </button>
      ))}
    </div>
  );

  return (
    <div
      className="bg-[#071A3E] text-white border-b border-[#00C2A8]/40 overflow-hidden select-none w-full"
      role="region"
      aria-label={tx(lang, 'Informations tarifs et taux du jour', 'Bansango ya ntalo mpe taux ya lelo', 'Daily rates and subscription pricing')}
    >
      <div className="w-full flex items-center overflow-hidden">
        <div className="w-full overflow-hidden py-2.5 text-left min-h-[34px] flex items-center">
          <div className="animate-nayo-marquee hover:[animation-play-state:paused] inline-flex flex-nowrap items-center text-slate-100">
            {renderStrip('a')}
            {renderStrip('b')}
          </div>
        </div>
      </div>
    </div>
  );
};
