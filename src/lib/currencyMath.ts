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

export interface WorldCurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  country: string;
  defaultRateToCdf: number;
}

export const WORLD_CURRENCIES: WorldCurrencyMeta[] = [
  { code: 'USD', symbol: '$', name: 'Dollar Américain', country: 'États-Unis / International', defaultRateToCdf: 2300 },
  { code: 'EUR', symbol: '€', name: 'Euro', country: 'Zone Euro / France / Allemagne', defaultRateToCdf: 2650 },
  { code: 'CDF', symbol: 'CDF', name: 'Franc Congolais', country: 'RDC - Kinshasa', defaultRateToCdf: 1 },
  { code: 'XAF', symbol: 'FCFA', name: 'Franc CFA (CEMAC)', country: 'Congo Brazzaville / Gabon / Cameroun', defaultRateToCdf: 3.8 },
  { code: 'XOF', symbol: 'FCFA', name: 'Franc CFA (UEMOA)', country: 'Sénégal / Côte d’Ivoire / Mali', defaultRateToCdf: 3.8 },
  { code: 'BRL', symbol: 'R$', name: 'Real Brésilien', country: 'Brésil', defaultRateToCdf: 450 },
  { code: 'GBP', symbol: '£', name: 'Livre Sterling', country: 'Royaume-Uni', defaultRateToCdf: 2900 },
  { code: 'CAD', symbol: 'CA$', name: 'Dollar Canadien', country: 'Canada', defaultRateToCdf: 1700 },
  { code: 'CHF', symbol: 'CHF', name: 'Franc Suisse', country: 'Suisse / Liechtenstein', defaultRateToCdf: 2700 },
  { code: 'JPY', symbol: '¥', name: 'Yen Japonais', country: 'Japon', defaultRateToCdf: 15 },
  { code: 'CNY', symbol: '¥', name: 'Yuan Chinois', country: 'Chine', defaultRateToCdf: 320 },
  { code: 'INR', symbol: '₹', name: 'Roupie Indienne', country: 'Inde', defaultRateToCdf: 28 },
  { code: 'ZAR', symbol: 'R', name: 'Rand Sud-Africain', country: 'Afrique du Sud', defaultRateToCdf: 125 },
  { code: 'NGN', symbol: '₦', name: 'Naira Nigérian', country: 'Nigéria', defaultRateToCdf: 1.5 },
  { code: 'KES', symbol: 'KSh', name: 'Shilling Kenyan', country: 'Kenya', defaultRateToCdf: 18 },
  { code: 'GHS', symbol: 'GH₵', name: 'Cedi Ghanéen', country: 'Ghana', defaultRateToCdf: 160 },
  { code: 'MAD', symbol: 'DH', name: 'Dirham Marocain', country: 'Maroc', defaultRateToCdf: 230 },
  { code: 'DZD', symbol: 'DA', name: 'Dinar Algérien', country: 'Algérie', defaultRateToCdf: 17 },
  { code: 'TND', symbol: 'DT', name: 'Dinar Tunisien', country: 'Tunisie', defaultRateToCdf: 750 },
  { code: 'EGP', symbol: 'E£', name: 'Livre Égyptienne', country: 'Égypte', defaultRateToCdf: 75 },
  { code: 'AED', symbol: 'AED', name: 'Dirham Émirats', country: 'Émirats Arabes Unis', defaultRateToCdf: 625 },
  { code: 'SAR', symbol: 'SR', name: 'Riyal Saoudien', country: 'Arabie Saoudite', defaultRateToCdf: 610 },
  { code: 'RUB', symbol: '₽', name: 'Rouble Russe', country: 'Russie', defaultRateToCdf: 25 },
  { code: 'KRW', symbol: '₩', name: 'Won Coréen', country: 'Corée du Sud', defaultRateToCdf: 1.7 },
  { code: 'AUD', symbol: 'AU$', name: 'Dollar Australien', country: 'Australie', defaultRateToCdf: 1500 },
  { code: 'NZD', symbol: 'NZ$', name: 'Dollar Néo-Zélandais', country: 'Nouvelle-Zélande', defaultRateToCdf: 1400 },
  { code: 'MXN', symbol: 'MX$', name: 'Peso Mexicain', country: 'Mexique', defaultRateToCdf: 130 },
  { code: 'ARS', symbol: 'AR$', name: 'Peso Argentin', country: 'Argentine', defaultRateToCdf: 2.2 },
  { code: 'CLP', symbol: 'CL$', name: 'Peso Chilien', country: 'Chili', defaultRateToCdf: 2.5 },
  { code: 'COP', symbol: 'CO$', name: 'Peso Colombien', country: 'Colombie', defaultRateToCdf: 0.6 },
  { code: 'PEN', symbol: 'S/', name: 'Sol Péruvien', country: 'Pérou', defaultRateToCdf: 620 },
  { code: 'PLN', symbol: 'zł', name: 'Zloty Polonais', country: 'Pologne', defaultRateToCdf: 580 },
  { code: 'SEK', symbol: 'kr', name: 'Couronne Suédoise', country: 'Suède', defaultRateToCdf: 220 },
  { code: 'NOK', symbol: 'kr', name: 'Couronne Norvégienne', country: 'Norvège', defaultRateToCdf: 210 },
  { code: 'DKK', symbol: 'kr', name: 'Couronne Danoise', country: 'Danemark', defaultRateToCdf: 355 },
  { code: 'CZK', symbol: 'Kč', name: 'Couronne Tchèque', country: 'République Tchèque', defaultRateToCdf: 100 },
  { code: 'HUF', symbol: 'Ft', name: 'Forint Hongrois', country: 'Hongrie', defaultRateToCdf: 6.5 },
  { code: 'RON', symbol: 'lei', name: 'Leu Roumain', country: 'Roumanie', defaultRateToCdf: 530 },
  { code: 'BGN', symbol: 'лв', name: 'Lev Bulgare', country: 'Bulgarie', defaultRateToCdf: 1350 },
  { code: 'TRY', symbol: '₺', name: 'Lire Turque', country: 'Turquie', defaultRateToCdf: 70 },
  { code: 'ILS', symbol: '₪', name: 'Shekel Israélien', country: 'Israël', defaultRateToCdf: 630 },
  { code: 'THB', symbol: '฿', name: 'Baht Thaïlandais', country: 'Thaïlande', defaultRateToCdf: 65 },
  { code: 'IDR', symbol: 'Rp', name: 'Roupie Indonésienne', country: 'Indonésie', defaultRateToCdf: 0.15 },
  { code: 'MYR', symbol: 'RM', name: 'Ringgit Malaisien', country: 'Malaisie', defaultRateToCdf: 500 },
  { code: 'PHP', symbol: '₱', name: 'Peso Philippin', country: 'Philippines', defaultRateToCdf: 40 },
  { code: 'SGD', symbol: 'S$', name: 'Dollar Singapourien', country: 'Singapour', defaultRateToCdf: 1750 },
  { code: 'HKD', symbol: 'HK$', name: 'Dollar de Hong Kong', country: 'Hong Kong', defaultRateToCdf: 295 },
  { code: 'TWD', symbol: 'NT$', name: 'Nouveau Dollar Taïwanais', country: 'Taïwan', defaultRateToCdf: 75 },
  { code: 'PKR', symbol: 'Rs', name: 'Roupie Pakistanaise', country: 'Pakistan', defaultRateToCdf: 8.2 },
  { code: 'BDT', symbol: '৳', name: 'Taka Bangladais', country: 'Bangladesh', defaultRateToCdf: 19 },
  { code: 'LKR', symbol: 'Rs', name: 'Roupie Sri-Lankaise', country: 'Sri Lanka', defaultRateToCdf: 7.5 },
  { code: 'VND', symbol: '₫', name: 'Dong Vietnamien', country: 'Vietnam', defaultRateToCdf: 0.09 },
  { code: 'UAH', symbol: '₴', name: 'Hryvnia Ukrainienne', country: 'Ukraine', defaultRateToCdf: 56 },
  { code: 'KZT', symbol: '₸', name: 'Tenge Kazakh', country: 'Kazakhstan', defaultRateToCdf: 4.8 },
  { code: 'QAR', symbol: 'QR', name: 'Riyal Qatari', country: 'Qatar', defaultRateToCdf: 630 },
  { code: 'KWD', symbol: 'KD', name: 'Dinar Koweïtien', country: 'Koweït', defaultRateToCdf: 7500 },
  { code: 'BHD', symbol: 'BD', name: 'Dinar Bahreïni', country: 'Bahreïn', defaultRateToCdf: 6100 },
  { code: 'OMR', symbol: 'OMR', name: 'Riyal Omanais', country: 'Oman', defaultRateToCdf: 5980 },
  { code: 'JOD', symbol: 'JD', name: 'Dinar Jordanien', country: 'Jordanie', defaultRateToCdf: 3250 },
  { code: 'LBP', symbol: 'LL', name: 'Livre Libanaise', country: 'Liban', defaultRateToCdf: 0.025 },
  { code: 'IQD', symbol: 'ID', name: 'Dinar Irakien', country: 'Irak', defaultRateToCdf: 1.7 },
  { code: 'IRR', symbol: 'IR', name: 'Rial Iranien', country: 'Iran', defaultRateToCdf: 0.05 },
  { code: 'AFN', symbol: '؋', name: 'Afghani Afghan', country: 'Afghanistan', defaultRateToCdf: 32 },
  { code: 'MVR', symbol: 'Rf', name: 'Rufiyaa Maldivienne', country: 'Maldives', defaultRateToCdf: 150 },
  { code: 'MMK', symbol: 'K', name: 'Kyat Myanmar', country: 'Myanmar', defaultRateToCdf: 1.1 },
  { code: 'LAK', symbol: '₭', name: 'Kip Laotien', country: 'Laos', defaultRateToCdf: 0.1 },
  { code: 'KHR', symbol: '៛', name: 'Riel Cambodgien', country: 'Cambodge', defaultRateToCdf: 0.56 },
  { code: 'BND', symbol: 'B$', name: 'Dollar Brunéien', country: 'Brunéi', defaultRateToCdf: 1750 },
  { code: 'MOP', symbol: 'MOP$', name: 'Pataca Macanaise', country: 'Macao', defaultRateToCdf: 286 },
  { code: 'MNT', symbol: '₮', name: 'Tugrik Mongol', country: 'Mongolie', defaultRateToCdf: 0.67 },
  { code: 'UZS', symbol: 'soʻm', name: 'Sum Ouzbek', country: 'Ouzbékistan', defaultRateToCdf: 0.18 },
  { code: 'KGS', symbol: 'сом', name: 'Som Kirghize', country: 'Kirghizistan', defaultRateToCdf: 26 },
  { code: 'TJS', symbol: 'SM', name: 'Somoni Tadjik', country: 'Tadjikistan', defaultRateToCdf: 210 },
  { code: 'TMT', symbol: 'TMT', name: 'Manat Turkmène', country: 'Turkménistan', defaultRateToCdf: 655 },
  { code: 'GEL', symbol: '₾', name: 'Lari Géorgien', country: 'Géorgie', defaultRateToCdf: 850 },
  { code: 'AMD', symbol: '֏', name: 'Dram Arménien', country: 'Arménie', defaultRateToCdf: 5.8 },
  { code: 'AZN', symbol: '₼', name: 'Manat Azerbaïdjanais', country: 'Azerbaïdjan', defaultRateToCdf: 1350 },
  { code: 'BYN', symbol: 'Br', name: 'Rouble Biélorusse', country: 'Biélorussie', defaultRateToCdf: 700 },
  { code: 'MDL', symbol: 'L', name: 'Leu Moldave', country: 'Moldavie', defaultRateToCdf: 130 },
  { code: 'ISK', symbol: 'kr', name: 'Couronne Islandaise', country: 'Islande', defaultRateToCdf: 17 },
  { code: 'RSD', symbol: 'din', name: 'Dinar Serbe', country: 'Serbie', defaultRateToCdf: 22 },
  { code: 'BAM', symbol: 'KM', name: 'Mark Convertible', country: 'Bosnie-Herzégovine', defaultRateToCdf: 1350 },
  { code: 'MKD', symbol: 'den', name: 'Denar Macédonien', country: 'Macédoine du Nord', defaultRateToCdf: 43 },
  { code: 'ALL', symbol: 'Lek', name: 'Lek Albanais', country: 'Albanie', defaultRateToCdf: 24 },
  { code: 'XPF', symbol: 'XPF', name: 'Franc CFP', country: 'Polynésie Française / Nouvelle-Calédonie', defaultRateToCdf: 22 },
  { code: 'XCD', symbol: 'EC$', name: 'Dollar des Caraïbes Orientales', country: 'Caraïbes', defaultRateToCdf: 850 },
  { code: 'CVE', symbol: 'Esc', name: 'Escudo Cap-Verdien', country: 'Cap-Vert', defaultRateToCdf: 24 },
  { code: 'AOA', symbol: 'Kz', name: 'Kwanza Angolais', country: 'Angola', defaultRateToCdf: 2.7 },
  { code: 'MZN', symbol: 'MT', name: 'Metical Mozambicain', country: 'Mozambique', defaultRateToCdf: 36 },
  { code: 'ZMW', symbol: 'ZK', name: 'Kwacha Zambien', country: 'Zambie', defaultRateToCdf: 88 },
  { code: 'BWP', symbol: 'P', name: 'Pula Botswanais', country: 'Botswana', defaultRateToCdf: 170 },
  { code: 'NAD', symbol: 'N$', name: 'Dollar Namibien', country: 'Namibie', defaultRateToCdf: 125 },
  { code: 'LSL', symbol: 'L', name: 'Loti Lesothan', country: 'Lesotho', defaultRateToCdf: 125 },
  { code: 'SZL', symbol: 'E', name: 'Lilangeni Swazi', country: 'Eswatini', defaultRateToCdf: 125 },
  { code: 'BIF', symbol: 'FBu', name: 'Franc Burundais', country: 'Burundi', defaultRateToCdf: 0.8 },
  { code: 'RWF', symbol: 'FRw', name: 'Franc Rwandais', country: 'Rwanda', defaultRateToCdf: 1.7 },
  { code: 'UGX', symbol: 'USh', name: 'Shilling Ougandais', country: 'Ouganda', defaultRateToCdf: 0.6 },
  { code: 'TZS', symbol: 'TSh', name: 'Shilling Tanzanien', country: 'Tanzanie', defaultRateToCdf: 0.9 },
  { code: 'SOS', symbol: 'Ssh', name: 'Shilling Somalien', country: 'Somalie', defaultRateToCdf: 4 },
  { code: 'ETB', symbol: 'Br', name: 'Birr Éthiopien', country: 'Éthiopie', defaultRateToCdf: 40 },
  { code: 'ERN', symbol: 'Nfk', name: 'Nakfa Érythréen', country: 'Érythrée', defaultRateToCdf: 150 },
  { code: 'DJF', symbol: 'Fdj', name: 'Franc Djiboutien', country: 'Djibouti', defaultRateToCdf: 13 },
  { code: 'SDG', symbol: 'SDG', name: 'Livre Soudanaise', country: 'Soudan', defaultRateToCdf: 3.8 },
  { code: 'SSP', symbol: 'SSP', name: 'Livre Sud-Soudanaise', country: 'Soudan du Sud', defaultRateToCdf: 15 },
  { code: 'KMF', symbol: 'CF', name: 'Franc Comorien', country: 'Comores', defaultRateToCdf: 5.4 },
  { code: 'MGA', symbol: 'Ar', name: 'Ariary Malgache', country: 'Madagascar', defaultRateToCdf: 0.5 },
  { code: 'MUR', symbol: 'Rs', name: 'Roupie Mauricienne', country: 'Maurice', defaultRateToCdf: 50 },
  { code: 'SCR', symbol: 'SR', name: 'Roupie Seychelloise', country: 'Seychelles', defaultRateToCdf: 165 },
  { code: 'MWK', symbol: 'MK', name: 'Kwacha Malawien', country: 'Malawi', defaultRateToCdf: 1.3 },
  { code: 'ZWL', symbol: 'ZWL$', name: 'Dollar Zimbabwéen', country: 'Zimbabwe', defaultRateToCdf: 7 },
  { code: 'GNF', symbol: 'FG', name: 'Franc Guinéen', country: 'Guinée', defaultRateToCdf: 0.26 },
  { code: 'STN', symbol: 'Db', name: 'Dobra Santoméen', country: 'Sao Tomé-et-Principe', defaultRateToCdf: 100 },
  { code: 'MRU', symbol: 'UM', name: 'Ouguiya Mauritanien', country: 'Mauritanie', defaultRateToCdf: 58 },
  { code: 'JMD', symbol: 'J$', name: 'Dollar Jamaïcain', country: 'Jamaïque', defaultRateToCdf: 15 },
  { code: 'TTD', symbol: 'TT$', name: 'Dollar de Trinité-et-Tobago', country: 'Trinité-et-Tobago', defaultRateToCdf: 340 },
  { code: 'BBD', symbol: 'BBD$', name: 'Dollar Barbadien', country: 'Barbade', defaultRateToCdf: 1150 },
  { code: 'BSD', symbol: 'BS$', name: 'Dollar Bahaméen', country: 'Bahamas', defaultRateToCdf: 2300 },
  { code: 'BZD', symbol: 'BZ$', name: 'Dollar Bélizien', country: 'Belize', defaultRateToCdf: 1150 },
  { code: 'HTG', symbol: 'G', name: 'Gourde Haïtienne', country: 'Haïti', defaultRateToCdf: 17 },
  { code: 'DOP', symbol: 'RD$', name: 'Peso Dominicain', country: 'République Dominicaine', defaultRateToCdf: 39 },
  { code: 'CUP', symbol: '$MN', name: 'Peso Cubain', country: 'Cuba', defaultRateToCdf: 95 },
  { code: 'UYU', symbol: '$U', name: 'Peso Uruguayen', country: 'Uruguay', defaultRateToCdf: 58 },
  { code: 'PYG', symbol: '₲', name: 'Guarani Paragوايen', country: 'Paraguay', defaultRateToCdf: 0.3 },
  { code: 'BOB', symbol: 'Bs.', name: 'Boliviano Bolivien', country: 'Bolivie', defaultRateToCdf: 330 },
  { code: 'GYD', symbol: 'GY$', name: 'Dollar Guyanais', country: 'Guyana', defaultRateToCdf: 11 },
  { code: 'SRD', symbol: '$', name: 'Dollar Surinamais', country: 'Suriname', defaultRateToCdf: 62 },
  { code: 'FJD', symbol: 'FJ$', name: 'Dollar Fidjien', country: 'Fidji', defaultRateToCdf: 1000 },
  { code: 'PGK', symbol: 'K', name: 'Kina Papouasien', country: 'Papouasie-Nouvelle-Guinée', defaultRateToCdf: 600 },
  { code: 'SBD', symbol: 'SI$', name: 'Dollar des Salomon', country: 'Îles Salomon', defaultRateToCdf: 270 },
  { code: 'VUV', symbol: 'VT', name: 'Vatu Vanuatais', country: 'Vanuatu', defaultRateToCdf: 19 },
  { code: 'WST', symbol: 'WS$', name: 'Tala Samoan', country: 'Samoa', defaultRateToCdf: 840 },
  { code: 'TOP', symbol: 'T$', name: 'Paʻanga Tongien', country: 'Tonga', defaultRateToCdf: 980 },
];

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
    acceptedName: 'Jérémie D.',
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
  if (digits.startsWith('00')) return normalizePhoneDigits(digits.slice(2));
  if (digits.startsWith('243')) return digits;
  if (digits.startsWith('0') && digits.length === 10) return `243${digits.slice(1)}`;
  if (digits.length === 9) return `243${digits}`;
  return digits;
}

export function isSameNormalizedPhone(a?: string | null, b?: string | null): boolean {
  const na = normalizePhoneDigits(a);
  const nb = normalizePhoneDigits(b);
  if (!na || !nb || na.length < 8 || nb.length < 8) return false;
  if (na === nb) return true;
  if (na.length >= 9 && nb.length >= 9 && na.slice(-9) === nb.slice(-9)) return true;
  return false;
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

export function formatDecimalFr(n: number, decimals = 2): string {
  const safe = Number.isFinite(n) ? n : 0;
  const factor = Math.pow(10, decimals);
  const rounded = Math.round(safe * factor) / factor;
  const [intPart, decPart] = rounded.toFixed(decimals).split('.');
  const spacedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return decimals > 0 ? `${spacedInt},${decPart}` : spacedInt;
}

export function convertFromCdf(
  amountCdf: number,
  currency: CurrencyCode,
  rates: ExchangeRates = DEFAULT_EXCHANGE_RATES
): number {
  if (!Number.isFinite(amountCdf) || amountCdf <= 0) return 0;
  const upper = String(currency || 'CDF').toUpperCase();
  if (upper === 'CDF') return Math.round(amountCdf);
  if (upper === 'USD') {
    const rate = rates.usdToCdf > 0 ? rates.usdToCdf : DEFAULT_EXCHANGE_RATES.usdToCdf;
    return Math.round((amountCdf / rate) * 100) / 100;
  }
  if (upper === 'EUR') {
    const rate = rates.eurToCdf > 0 ? rates.eurToCdf : DEFAULT_EXCHANGE_RATES.eurToCdf;
    return Math.round((amountCdf / rate) * 100) / 100;
  }
  const customRate = rates.customRates?.[upper];
  if (customRate && customRate > 0) {
    return Math.round((amountCdf / customRate) * 100) / 100;
  }
  const meta = WORLD_CURRENCIES.find((c) => c.code === upper);
  const baseRate = meta ? meta.defaultRateToCdf : 1;
  return Math.round((amountCdf / baseRate) * 100) / 100;
}

export function formatSingleCurrency(amount: number, currency: CurrencyCode): string {
  const upper = String(currency || 'CDF').toUpperCase();
  const meta = WORLD_CURRENCIES.find((c) => c.code === upper);
  const symbol = meta ? meta.symbol : upper;
  if (upper === 'CDF') {
    return `${formatDots(amount)} ${symbol}`;
  }
  return `${formatDecimalFr(amount, 2)} ${symbol}`;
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
