export type CurrencyCode = 'CDF' | 'USD' | 'EUR';

export type AppLanguage = 'fr' | 'en' | 'ln' | 'sw' | 'pt' | 'es';
export type SiteLanguage = 'fr' | 'en' | 'ln' | 'sw' | 'pt' | 'es';

export type CountryRestrictionStatus = 'AUTHORIZED' | 'VIEW_ONLY' | 'BLOCKED_TOTAL';

export type CatalogPhase = 'Phase 1' | 'Phase 2' | 'Phase 3' | 'Phase 4';

export interface ExchangeRates {
  usdToCdf: number;
  eurToCdf: number;
  customRates?: Record<string, number>;
  rateSource?: 'admin' | 'indicatif';
  officialConfirmed?: boolean;
  updatedAt?: string;
}

export type SubscriptionCategoryCode = 'A' | 'B' | 'C';

export type CategoryPriceMatrix = Record<AccountCategory, Record<SubscriptionCategoryCode, number>>;

export interface PaymentNumberEntry {
  id: string;
  operator: 'M-Pesa' | 'Orange Money' | 'Airtel Money';
  label: string;
  phone: string;
  acceptedName: string;
  enabled: boolean;
  order: number;
}

export interface AppSettingsConfig {
  maxPriceFilter: number;
  tauxUSD: number;
  tauxEUR: number;
  priceExpertCdf?: number;
  priceVendeurCdf?: number;
  priceFournisseurCdf?: number;
  priceEntrepriseCdf?: number;
  categoryPricing?: CategoryPriceMatrix;
  paymentNumbers?: PaymentNumberEntry[];
  mpesaNumber?: string;
  mpesaName?: string;
  freeUntilJanuary?: boolean;
  priorityPhotoUrl?: string;
  priorityTitle?: string;
  priorityLink?: string;
  defaultLanguage?: SiteLanguage;
  enabledLanguages?: SiteLanguage[];
  updatedAt?: string;
}

export interface BannerDocItem {
  id: string;
  title: string;
  photoUrl: string;
  whatsappLink?: string;
  description?: string;
  order?: number;
  active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type UserRole = 'CLIENT' | 'PRESTATAIRE' | 'ENTREPRISE' | 'ADMIN';

export type AccountCategory = 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE';

export type SubscriptionStatus = 'EN ATTENTE' | 'ACTIF' | 'EXPIRÉ' | 'SUSPENDU' | 'INACTIF';
export type AccountActivationSource =
  | 'AUTO_PAIEMENT'
  | 'ADMIN_MANUAL'
  | 'MANUEL_BOSS'
  | 'EN_ATTENTE'
  | 'EXEMPT_ADMIN'
  | 'HISTORIQUE_SANS_PREUVE'
  | 'REFUSE_BOSS';

export type AvailabilityStatus = 'Disponible' | 'Occupé';

export type PaymentOperator =
  | 'Orange Money'
  | 'Airtel Money'
  | 'M-Pesa'
  | 'Cash après livraison'
  | 'Carte Bancaire (Stripe)'
  | 'Transfert Bancaire'
  | 'Western Union'
  | 'MoneyGram';

export type JobOfferType = 'Emploi CDI' | 'CDD' | 'Stage' | 'Mission' | 'Freelance';
export type CvVisibility = 'PRIVE' | 'ENTREPRISES_VERIFIEES' | 'ADMIN_UNIQUEMENT';

export type JobModerationStatus = 'EN ATTENTE' | 'VALIDÉE' | 'REFUSÉE' | 'SUSPENDUE';

export type ApplicationStatus = 'Envoyée' | 'Acceptée' | 'Refusée';

export type QuoteStatus = 'En attente' | 'Proposé' | 'Acceptée' | 'Terminée' | 'Refusée' | 'Négociation';

export type AdStatus = 'EN ATTENTE' | 'ACTIVE' | 'EN PAUSE' | 'TERMINÉE' | 'EXPIRÉE' | 'REFUSÉE' | 'SUSPENDUE';

export type AdPlanDays = 1 | 7 | 30;

export type AdPosition = 'HAUT' | 'MILIEU' | 'BAS';

export type AdMediaType = 'PHOTO' | 'VIDEO';

export type FounderDurationKey =
  | '5_DAYS'
  | '7_DAYS'
  | '2_WEEKS'
  | '3_WEEKS'
  | '4_WEEKS'
  | '1_MONTH'
  | '2_MONTHS'
  | '3_MONTHS'
  | '4_MONTHS'
  | '1_YEAR';

export interface SiteSettings {
  logoDataUrl?: string;
  siteName: string;
  primaryColor: string;
  accentColor: string;
  heroTitle: string;
  heroSubtitle: string;
  supportWhatsapp: string;
  price1WeekCdf: number;
  price1MonthCdf: number;
  price3MonthsCdf: number;
  inactivityDays: number;
  mapEnabled: boolean;
  sosEnabled: boolean;
  invoiceCompanyName?: string;
  invoiceAddress?: string;
  invoiceWhatsapp?: string;
  invoiceStampDataUrl?: string;
  invoiceSignatureLabel?: string;
  promoDiscountText?: string;
  promoDuration?: string;
  promoStatus?: 'ACTIF' | 'EN PAUSE';
  version_site?: string;
  temps_veille_secondes?: number;
}

export interface RuntimeVersionConfig {
  id: 'config';
  version_site: string;
  temps_veille_secondes: number;
  updatedAt?: string;
}

export type MaterialVisualKey =
  | 'sable'
  | 'ciment'
  | 'caillasse'
  | 'bois'
  | 'toles'
  | 'fer'
  | 'gravier'
  | 'briques'
  | 'peinture'
  | 'carrelage';

export interface UserAccount {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  phone: string;
  phoneStatus?: 'OK' | 'ABNORMAL_243';
  phoneDigitsLength?: number;
  pendingPhoneFix?: boolean;
  whatsappVerified?: boolean;
  hasSecretCode?: boolean;
  province?: string;
  commune: string;
  quartier?: string;
  avenue?: string;
  parcelNumber?: string;
  currentProvince?: string;
  currentCommune?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  canTravel?: boolean;
  avatarDataUrl?: string;
  matricule?: string;
  jobMatricule?: string;
  jobStatus?: 'EN ATTENTE' | 'ACTIF';
  cvSummary?: string;
  suspended: boolean;
  suspendu?: boolean;
  countryCode?: string;
  country?: string;
  preferredCountry?: string;
  preferredCurrency?: string;
  preferredLanguage?: AppLanguage;
  countryConfirmedAt?: string;
  conditionsAccepted?: boolean;
  conditionsAcceptedAt?: string;
  hasContact?: boolean;
  lastActiveAt?: string;
  warned55At?: string | null;
  inactiveCleanedAt?: string | null;
  createdAt: string;
  providerId?: string;
  companyId?: string;
  adminVisibleCode?: string;
  codeSecret?: string;
  idDocumentDataUrl?: string;
  diplomaDocUrl?: string;
  diplomaVerified?: boolean;
  companyLogoDataUrl?: string;
  linkedPersonId?: string;
  roles?: string[];
  secondaryMatricules?: string[];
  mergedInto?: string;
  mergedFrom?: string[];
  archived?: boolean;
  archivedAt?: string;
  subscriptionStatus?: SubscriptionStatus;
  subscriptionStartAt?: string | null;
  subscriptionEndAt?: string | null;
  subscriptionCategory?: SubscriptionCategoryCode;
  activationSource?: AccountActivationSource;
  activatedAt?: string | null;
  activatedBy?: string | null;
  activationRejectedReason?: string;
  trashedAt?: string | null;
  trashRetainUntil?: string | null;
}

export interface IndustrialSubcategory {
  code: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
  title: string;
  services: string[];
}

export interface DepartmentItem {
  id: string;
  name: string;
  priority: boolean;
  order: number;
  iconKey: string;
  description: string;
  services: string[];
  active: boolean;
  phase?: CatalogPhase;
  basePriceCdf?: number;
  province?: string;
  commune?: string;
  photoDataUrl?: string;
}

export interface ExpertRealization {
  id: string;
  title: string;
  commune: string;
  visualKey: string;
  year: string;
  beforePhotoDataUrl?: string;
  afterPhotoDataUrl?: string;
}

export type VerificationTier = 'NIVEAU_1' | 'NIVEAU_2' | 'SOUMIS' | 'VERIFIE';

export interface ExpertProfile {
  id: string;
  userId: string;
  accountType: 'PRESTATAIRE' | 'ENTREPRISE';
  accountCategory: AccountCategory;
  matricule?: string;
  linkedPersonId?: string;
  trashedAt?: string | null;
  trashRetainUntil?: string | null;
  name: string;
  profession: string;
  departmentId: string;
  province?: string;
  commune: string;
  quartier?: string;
  currentProvince?: string;
  currentCommune?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  zones: string[];
  canTravel?: boolean;
  dispoNow?: boolean;
  dispoMetier?: string;
  dispoUntil?: string | null;
  deliveryToday?: boolean;
  stockCommune?: string;
  stockQuantityLabel?: string;
  phone: string;
  whatsapp?: string;
  email: string;
  priceCdf: number | null;
  priceLabel: string;
  description: string;
  avis?: string;
  verified: boolean;
  idVerified?: boolean;
  idDocType?: IdentityDocumentType;
  diplomaDocUrl?: string;
  diplomaAutoVerified?: boolean;
  whatsappVerified?: boolean;
  verificationTier?: VerificationTier;
  workPhotos?: string[];
  idDocumentDataUrl?: string;
  verificationVideoDataUrl?: string;
  regulatedCertDataUrl?: string;
  vehicleDocsDataUrl?: string;
  availability: AvailabilityStatus;
  rating: number;
  reviewCount: number;
  viewsCount: number;
  requestsCount: number;
  declaredRevenueCdf: number;
  avatarKey: string;
  avatarDataUrl?: string;
  companyLogoDataUrl?: string;
  photoUrl?: string;
  realizations: ExpertRealization[];
  commercialOffers?: string[];
  activities?: string[];
  servicesList?: string[];
  productsSummary?: string[];
  companyCategory?: 'VENTE' | 'SERVICE' | 'RECRUTEMENT';
  pricingMode?: 'FIXED' | 'NEGOTIABLE' | 'NO_PRICE';
  websiteUrl?: string;
  hasContact?: boolean;
  subscriptionStatus: SubscriptionStatus;
  subscriptionCategory?: SubscriptionCategoryCode;
  subscriptionStartAt: string | null;
  subscriptionEndAt: string | null;
  subscriptionRejectionReason?: string;
  activationSource?: AccountActivationSource;
  activatedAt?: string | null;
  activatedBy?: string | null;
  activationRejectedReason?: string;
  reminderSent2dAt?: string;
  reminderSent0dAt?: string;
  mergedInto?: string;
  mergedFrom?: string[];
  secondaryMatricules?: string[];
  archived?: boolean;
  archivedAt?: string;
  hidden?: boolean;
  createdAt: string;
}

export type RegistrationAccountType = 'CLIENT' | 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'CV';

export interface MaterialItem {
  id: string;
  sellerId: string;
  name: string;
  category: string;
  unit: string;
  priceCdf: number;
  supplier: string;
  sellerPhone: string;
  whatsapp?: string;
  province?: string;
  commune: string;
  stockCommune?: string;
  deliveryToday?: boolean;
  stockQuantityLabel?: string;
  isRental?: boolean;
  pricePerHourCdf?: number;
  pricePerDayCdf?: number;
  cautionCdf?: number;
  photoDataUrl?: string;
  photoUrl?: string;
  videoUrl?: string;
  videoDataUrl?: string;
  visualKey: MaterialVisualKey;
  description: string;
  inStock: boolean;
  status?: string;
  statut?: string;
  approved?: boolean;
  visible?: boolean;
  featuredHome?: boolean;
  marketCategory?: 'Matériaux' | 'Location Grue' | 'Boutique';
  createdAt?: string;
}

export interface QuoteProposal {
  quoteNumber: string;
  description: string;
  quantity: number;
  unitPriceCdf: number;
  totalCdf: number;
  estimatedDate: string;
  negotiationNote?: string;
  respondedAt: string;
}

export interface QuoteRequest {
  id: string;
  quoteGroupId?: string;
  quoteNumber?: string;
  clientId: string;
  clientName: string;
  clientMatricule?: string;
  clientPhone: string;
  providerId: string;
  providerName: string;
  providerMatricule?: string;
  service: string;
  problemCategory?: string;
  problemChecklist?: string[];
  urgency?: 'Normale' | 'Aujourd\'hui' | 'Urgente';
  province?: string;
  commune: string;
  quartier?: string;
  avenue?: string;
  address: string;
  destinationText?: string;
  estimatedPriceCdf?: number;
  etaMinutes?: number;
  gpsLat?: number;
  gpsLng?: number;
  details: string;
  photoName?: string;
  photosDataUrls?: string[];
  videoDataUrl?: string;
  desiredDate: string;
  budgetCdf: string;
  status: QuoteStatus;
  locked?: boolean;
  proposal?: QuoteProposal;
  invoiceId?: string;
  archived?: boolean;
  isTestOrder?: boolean;
  createdAt: string;
}

export type InvoiceCategory = 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE';
export type InvoicePaymentStatus = 'EN_ATTENTE' | 'PAYEE_CONFIRMEE' | 'ANNULEE';
export type InvoiceVerificationStatus = 'VALIDE' | 'ANNULEE' | 'INTROUVABLE';

export interface InvoiceLineItem {
  label: string;
  quantity: number;
  unitPrice: number;
  total: number;
}

export interface InvoiceHistoryEntry {
  id: string;
  action: 'EMISE' | 'CORRECTION' | 'ANNULATION' | 'PAIEMENT_CONFIRME';
  note: string;
  actorName: string;
  actorRole: string;
  previousAmountCdf?: number;
  nextAmountCdf?: number;
  createdAt: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string; // NAYO-FAC-XXX
  quoteId?: string;
  invoiceCategory?: InvoiceCategory;
  clientId: string;
  clientName: string;
  clientMatricule: string;
  clientPhone: string;
  providerId: string;
  providerName: string;
  providerMatricule: string;
  providerPhone: string;
  service: string;
  description: string;
  quantity?: number;
  unitPriceCdf?: number;
  amountCdf: number;
  currency: CurrencyCode;
  originalAmount?: number;
  originalCurrency?: string;
  exchangeRateSnapshot?: {
    usdToCdf: number;
    eurToCdf: number;
    source: 'admin' | 'indicatif';
    updatedAt?: string;
  };
  items?: InvoiceLineItem[];
  paymentMethod: PaymentOperator | 'Espèces' | 'Mobile Money' | 'Cash';
  paymentStatus?: InvoicePaymentStatus;
  paymentConfirmedAt?: string;
  paymentConfirmedBy?: string;
  paymentRef?: string;
  status?: 'VALIDE' | 'ANNULEE';
  signatureHmac?: string;
  verificationCode?: string;
  cancelledAt?: string;
  cancelledBy?: string;
  cancellationReason?: string;
  history?: InvoiceHistoryEntry[];
  tvaApplicable: false;
  beforePhotos: string[];
  afterPhotos: string[];
  locked: true;
  disputeFlagged?: boolean;
  disputeReason?: string;
  disputeAt?: string;
  archived?: boolean;
  createdAt: string;
}

export type MaterialOrderStatus =
  | 'EN ATTENTE'
  | 'EN PRÉPARATION'
  | 'EN LIVRAISON'
  | 'LIVRÉE'
  | 'ANNULÉE'
  | 'Envoyée via WhatsApp'
  | 'Confirmée';

export interface MaterialOrder {
  id: string;
  orderNumber?: string; // NAYO-CMD-XXX
  clientId?: string;
  clientName: string;
  clientMatricule?: string;
  clientPhone: string;
  materialId: string;
  materialName: string;
  quantity: number;
  unitPriceCdf: number;
  totalCdf: number;
  province?: string;
  commune: string;
  status: MaterialOrderStatus;
  whatsappAlertSentAt?: string;
  whatsappAlertMessage?: string;
  isTestOrder?: boolean;
  updatedAt?: string;
  createdAt: string;
}

export type MachineryStatus = 'DISPO' | 'LOUÉ' | 'EN MAINTENANCE';

export interface MachineryItem {
  id: string;
  name: string;
  category: 'Grue' | 'Bétonnière' | 'Camion Benne' | 'Tracteur' | 'Groupe Électrogène' | 'Autre Engin';
  photoDataUrl?: string;
  pricePerDayCdf: number;
  pricePerHourCdf: number;
  province: string;
  commune: string;
  status: MachineryStatus;
  description?: string;
  operatorIncluded?: boolean;
  createdAt: string;
}

export interface MachineryRental {
  id: string;
  rentalNumber: string; // NAYO-LOC-XXX
  machineryId: string;
  machineryName: string;
  clientUserId?: string;
  clientName: string;
  clientMatricule?: string;
  clientPhone: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  totalDays: number;
  totalCdf: number;
  province: string;
  commune: string;
  notes?: string;
  status: 'EN COURS' | 'TERMINÉE' | 'ANNULÉE';
  returnedAt?: string;
  createdAt: string;
}

export type PosterTemplate =
  | 'RECHERCHE_EXPERT'
  | 'PROMO_MATERIAUX'
  | 'LOCATION_ENGINS'
  | 'RECRUTEMENT_EMPLOI'
  | 'NOUVEAU_PARTENAIRE';

export type PosterFormat = '1080x1080' | '1080x1920' | '1240x1754';

export interface MarketingPoster {
  id: string;
  template: PosterTemplate;
  format: PosterFormat;
  title: string;
  subtitle: string;
  priceLabel?: string;
  whatsapp: string;
  matricule?: string;
  photoDataUrl?: string;
  previewDataUrl?: string;
  createdAt: string;
}

export interface Review {
  id: string;
  providerId: string;
  providerName: string;
  clientId: string;
  clientName: string;
  rating: number;
  comment: string;
  hidden: boolean;
  reported: boolean;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  targetType: 'review' | 'provider' | 'conversation' | 'user' | 'espace' | 'invoice' | 'ad';
  targetId: string;
  providerId: string;
  providerName: string;
  reporterName: string;
  reporterUserId?: string;
  reporterMatricule?: string;
  reporterPhone?: string;
  reportedUserId?: string;
  reportedUserName?: string;
  reportedUserMatricule?: string;
  conversationId?: string;
  severity?: 'normal' | 'urgent';
  reason: string;
  status: 'Ouvert' | 'Résolu';
  createdAt: string;
}

export interface ConversationMessage {
  id: string;
  senderUserId: string;
  senderName: string;
  senderRole: UserRole;
  senderMatricule: string;
  text: string;
  suspectFlagged?: boolean;
  matchedKeywords?: string[];
  createdAt: string;
}

export interface ConversationThread {
  id: string;
  clientUserId: string;
  clientName: string;
  clientMatricule: string;
  clientPhone: string;
  partnerUserId: string;
  partnerProviderId?: string;
  partnerName: string;
  partnerMatricule: string;
  partnerPhone: string;
  partnerCategory: AccountCategory | 'CLIENT';
  subject: string;
  contextType: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'MARCHE' | 'EMPLOI';
  messages: ConversationMessage[];
  reported: boolean;
  reportCount: number;
  hasSuspectWords: boolean;
  suspectKeywords: string[];
  lastMessageAt: string;
  createdAt: string;
}

export interface AdminSecurityAlerts {
  newReports: ReportItem[];
  repeatReportedAccounts: Array<{
    userId: string;
    name: string;
    matricule: string;
    phone: string;
    role: UserRole;
    reportCount: number;
    suspended: boolean;
    lastReason: string;
  }>;
  suspectConversations: ConversationThread[];
}

export interface SubscriptionPayment {
  id: string;
  providerId: string;
  userId?: string;
  matricule?: string;
  providerName: string;
  accountType: 'CLIENT' | 'PRESTATAIRE' | 'ENTREPRISE';
  accountCategory: AccountCategory;
  categoryCode?: SubscriptionCategoryCode;
  categoryLabel?: string;
  durationDays?: number;
  operator: PaymentOperator;
  amountCdf: number;
  expectedAmountCdf?: number;
  paidAmountCdf?: number;
  payerPhone?: string;
  recipientPhone?: string;
  recipientName?: string;
  currency?: CurrencyCode;
  paidAmount?: number;
  transactionRef: string;
  proofImageName?: string;
  proofDataUrl?: string;
  proofHash?: string;
  proofFileModifiedAt?: number;
  verificationStatus?: 'CORRECT' | 'REJETÉE';
  verificationCheckSummary?: string;
  rejectionReason?: string;
  status: 'En attente' | 'Validé' | 'Rejeté' | 'Expiré';
  receiptCode: string;
  createdAt: string;
  validatedAt?: string;
  expiresAt?: string;
  triageColor?: TriageColor;
  triageScore?: number;
  triageLabel?: string;
  conditionsAccepted?: boolean;
  conditionsAcceptedAt?: string;
  ocrSummary?: string;
  screenshotWidth?: number;
  screenshotHeight?: number;
  matchedPaiementRecuId?: string;
  expertId?: string;
  nomExpert?: string;
  telephoneInscription?: string;
  telephonePaiement?: string;
  referenceTransaction?: string;
  montant?: number;
  operateur?: string;
  captureUrl?: string;
  statut?: 'en_attente' | 'valide' | 'refuse' | 'expire';
  dateSoumission?: string;
  accountUserId?: string;
  submissionMode?: 'SCREENSHOT' | 'MANUAL_REF' | 'STRIPE_CHECKOUT';
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
}

export type FraudReasonCode =
  | 'DUPLICATE_REF'
  | 'WRONG_RECIPIENT'
  | 'INCOMPLETE_CAPTURE'
  | 'EXPIRED_RECEIPT'
  | 'PIRACY_ATTEMPT'
  | 'INVALID_FORMAT'
  | 'WRONG_AMOUNT';

export interface BlockedAttemptRecord {
  id: string;
  userId?: string;
  userName: string;
  userPhone: string;
  accountCategory?: AccountCategory;
  operator: string;
  transactionRef: string;
  paidAmountCdf?: number;
  recipientPhone?: string;
  reasonCode: FraudReasonCode;
  detail: string;
  reviewed?: boolean;
  createdAt: string;
}

export interface JobOffer {
  id: string;
  companyId: string;
  companyName: string;
  companyLogoKey: string;
  title: string;
  type: JobOfferType;
  domain: string;
  province?: string;
  commune: string;
  country?: string;
  conditions?: string;
  isInternational?: boolean;
  reportCount?: number;
  salaryCdf?: number | null;
  salaryLabel: string;
  description: string;
  skills: string[];
  deadline: string;
  positions: number;
  status: JobModerationStatus;
  createdAt: string;
}

export interface JobApplication {
  id: string;
  jobId: string;
  jobTitle: string;
  companyId: string;
  companyName: string;
  candidateUserId?: string;
  matricule?: string;
  paymentStatus?: 'EN ATTENTE' | 'ACTIF';
  fullName: string;
  whatsapp: string;
  email: string;
  province?: string;
  commune: string;
  skills: string;
  presentation: string;
  cvFileName?: string;
  cvDataUrl?: string;
  passportPhotoDataUrl?: string;
  desiredTrade?: string;
  experience?: string;
  consentShare?: boolean;
  consentAt?: string;
  cvVisibility?: CvVisibility;
  status: ApplicationStatus;
  createdAt: string;
}

export interface CvItem {
  id: string;
  ownerUserId?: string;
  nom: string;
  photoUrl?: string;
  metier: string;
  experience: string;
  whatsapp: string;
  ville: string;
  country?: string;
  skills?: string[];
  description?: string;
  visibility?: CvVisibility;
  consentShare?: boolean;
  consentAt?: string;
  cvFileName?: string;
  cvMimeType?: string;
  cvDataUrl?: string;
  hasDirectContact?: boolean;
  createdAt: string;
}

export interface PortfolioEntry {
  id: string;
  userId: string;
  kind: 'Compétence' | 'Réalisation' | 'Formation' | 'Mission';
  title: string;
  detail: string;
  yearOrDuration: string;
  createdAt: string;
}

export interface AdminLogEntry {
  id: string;
  adminName: string;
  action: string;
  targetLabel: string;
  ip?: string;
  createdAt: string;
}

export interface SubscriptionConfig {
  monthlyPriceCdf: number;
  durationDays: number;
  priceExpertCdf?: number;
  priceVendeurCdf?: number;
  priceFournisseurCdf?: number;
  priceEntrepriseCdf?: number;
  categoryPricing?: CategoryPriceMatrix;
  paymentNumbers?: PaymentNumberEntry[];
  mpesaNumber?: string;
  mpesaName?: string;
  freeUntilJanuary?: boolean;
}

export interface AdLikeEntry {
  userId: string;
  userName: string;
  userMatricule: string;
  likedAt: string;
}

export interface AdCommentReply {
  id: string;
  authorUserId: string;
  authorName: string;
  authorMatricule: string;
  authorAvatarDataUrl?: string;
  isAdmin?: boolean;
  isAdOwner?: boolean;
  text: string;
  createdAt: string;
}

export interface AdComment {
  id: string;
  authorUserId: string;
  authorName: string;
  authorMatricule: string;
  authorAvatarDataUrl?: string;
  text: string;
  pinned?: boolean;
  replies?: AdCommentReply[];
  createdAt: string;
}

export interface AdMediaItem {
  id: string;
  type: AdMediaType;
  dataUrl: string;
  mediaUrl?: string;
  durationSec?: number;
}

export type AdDurationUnit = 'Heures' | 'Jours' | 'Semaines' | 'Mois' | 'Année';

export type AdSoundType = 'voix_boss' | 'musique' | 'chanson' | 'son_pret' | 'vide';

export type AdPresetSoundName = 'Promo' | 'Urgent' | 'Fête' | 'Aucun';

export interface VisitorGeoZone {
  province?: string;
  ville?: string;
  pays?: string;
  zone?: 'PROVINCE' | 'PAYS' | 'INTERNATIONAL' | string;
  source?: string;
}
export type AdZoneCategory =
  | 'INTERNATIONAL'
  | 'CONTINENTAL'
  | 'NATIONAL'
  | 'PROVINCIAL'
  | 'VILLE'
  | 'PROVINCE'
  | 'PAYS';

export interface BillboardZonePricing {
  provinceCdf: number;
  paysCdf: number;
  internationalCdf: number;
  priceProvinceCdf?: number;
  pricePaysCdf?: number;
  priceInternationalCdf?: number;
  updatedAt?: string;
  updatedAtIso?: string;
}

export interface SecurityBanRecord {
  id: string;
  targetType: 'ip' | 'phone' | 'user' | string;
  value: string;
  reason: string;
  active: boolean;
  bannedAt: string;
  ville?: string;
  pays?: string;
  createdAt?: string;
}

export interface SecurityAttackLog {
  id: string;
  ip?: string;
  type?: string;
  attackType?: string;
  detail?: string;
  target?: string;
  blockedAt: string;
  date?: string;
  heure?: string;
  ville?: string;
  pays?: string;
}

export interface RestoreBackupEntry {
  id: string;
  label: string;
  createdAt: string;
  sizeBytes?: number;
  counts?: Record<string, number>;
}

export interface AdminNotificationInsight {
  id: string;
  level: 'info' | 'warn' | 'alert';
  title?: string;
  message: string;
  createdAt: string;
}

export interface BillboardAd {
  id: string;
  adType?: 'externe' | 'compte';
  type?: 'externe' | 'compte';
  nomSociete?: string;
  numeroWhatsapp?: string;
  compteId?: string;
  nomCompte?: string;
  dateCreation?: string;
  statut?: 'actif' | 'inactif';
  providerId: string;
  providerName: string;
  accountCategory: AccountCategory;
  providerProvince?: string;
  providerCommune: string;
  providerRating: number;
  title: string;
  description: string;
  lien?: string;
  imageUrl?: string;
  imageUrls?: string[];
  videoUrl?: string;
  audioUrl?: string;
  sonType?: AdSoundType;
  sonPretLabel?: AdPresetSoundName | '';
  aExpiration?: boolean;
  dureeNombre?: number;
  dureeUnite?: AdDurationUnit;
  datePublication?: string;
  dateExpiration?: string;
  mediaUrl?: string;
  photoDataUrl?: string;
  videoDataUrl?: string;
  mediaItems?: AdMediaItem[];
  mediaType?: AdMediaType;
  videoDurationSec?: number;
  position?: AdPosition;
  priceLabel?: string;
  isFounderAd?: boolean;
  linkedUserId?: string;
  linkedClientMatricule?: string;
  linkedProfession?: string;
  linkedAvatarDataUrl?: string;
  linkedDispoNow?: boolean;
  whatsappLink?: string;
  hasContact?: boolean;
  reportsCount?: number;
  targetScope?: 'RDC' | 'PROVINCE' | 'COMMUNE';
  targetProvince?: string;
  targetCommune?: string;
  pinnedTop?: boolean;
  visualKey: string;
  durationDays: AdPlanDays;
  amountCdf: number;
  currency?: CurrencyCode;
  paidAmount?: number;
  operator: PaymentOperator;
  transactionRef: string;
  proofImageName?: string;
  proofDataUrl?: string;
  status: AdStatus;
  startAt: string | null;
  endAt: string | null;
  startDate?: string;
  endDate?: string;
  targetBlock: 'market' | 'experts' | 'companies' | 'jobs';
  likedBy?: AdLikeEntry[];
  likesCount?: number;
  comments?: AdComment[];
  publishedAt?: string;
  vues?: number;
  vues_totales?: number;
  actions_click?: number;
  actions_whatsapp?: number;
  clics_voir?: number;
  clics_whatsapp?: number;
  zone_secrete?: 'INTERNATIONAL' | 'CONTINENTAL' | 'NATIONAL' | 'PROVINCIAL' | 'VILLE' | 'PROVINCE' | 'PAYS';
  continent_secret?: string;
  province_secrete?: string;
  ville_secrete?: string;
  pays_secret?: string;
  allProvinces?: boolean;
  updatedAt?: string;
  createdAt: string;
}

export type SecretAdZone5 = 'INTERNATIONAL' | 'CONTINENTAL' | 'NATIONAL' | 'PROVINCIAL' | 'VILLE';

export interface ChatRemarqueClient {
  id: string;
  userId?: string | null;
  userName?: string;
  userEmail?: string;
  question: string;
  reply: string;
  category: 'INSCRIPTION' | 'VENTE' | 'ACHAT' | 'CONDITIONS' | 'PRIX' | 'HANDOFF' | 'SECURITE' | 'AUTRE';
  understood: boolean;
  needsWhatsappFollowup?: boolean;
  ip: string;
  country: string;
  createdAt: string;
}

export interface ChatSignalement {
  id: string;
  userId?: string | null;
  userName: string;
  userEmail: string;
  question: string;
  strikeCount: number;
  action: 'WARNING' | 'SIGNALEMENT' | 'BLOCKED';
  ip: string;
  country: string;
  createdAt: string;
}

export interface CommerceProduct {
  id: string;
  sellerId: string;
  sellerName: string;
  sellerRole: string;
  sellerVerified: boolean;
  sellerRating: number;
  sellerSalesCount: number;
  name: string;
  description: string;
  category: string;
  priceUsd: number;
  stock: number;
  country: string;
  city: string;
  weightKg: number;
  deliveryDelay: string;
  photos: string[];
  status: 'PENDING_REVIEW' | 'ONLINE' | 'PAUSED' | 'REJECTED';
  createdAt: string;
  updatedAt: string;
}

export type CommerceOrderStatus =
  | 'EN_ATTENTE_PAIEMENT'
  | 'PAYE'
  | 'EN_PREPARATION'
  | 'ENVOYE'
  | 'EN_TRANSIT'
  | 'ARRIVE_KINSHASA'
  | 'LIVRE'
  | 'RECU'
  | 'PROBLEME'
  | 'REMBOURSE';

export interface CommerceOrder {
  id: string;
  orderNumber: string;
  productId: string;
  productName: string;
  productPhoto?: string;
  sellerId: string;
  sellerName: string;
  sellerCountry: string;
  buyerId: string;
  buyerName: string;
  buyerEmail?: string;
  quantity: number;
  unitPriceUsd: number;
  totalUsd: number;
  commissionUsd: number;
  sellerNetUsd: number;
  shippingAddress: string;
  status: CommerceOrderStatus;
  escrowStatus: 'PENDING_PAYMENT' | 'LOCKED' | 'RELEASED' | 'REFUNDED';
  carrier?: string;
  trackingNumber?: string;
  shippedAt?: string;
  deliveredAt?: string;
  releasedAt?: string;
  autoReleaseAt?: string;
  reviewed?: boolean;
  sellerNotifiedAt?: string;
  isTestOrder?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CommerceDispute {
  id: string;
  orderId: string;
  orderNumber: string;
  productId: string;
  buyerId: string;
  buyerName: string;
  sellerId: string;
  sellerName: string;
  reason: 'COLIS_NON_RECU' | 'FAUX_PRODUIT' | 'PRODUIT_CASSE' | 'PRODUIT_DIFFERENT';
  explanation: string;
  photoDataUrl?: string;
  status: 'OPEN' | 'REFUNDED_BUYER' | 'RELEASED_SELLER';
  adminNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface CommerceReview {
  id: string;
  orderId: string;
  productId: string;
  sellerId: string;
  buyerId: string;
  buyerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export type PartnerStatus = 'ACTIF' | 'EN_PAUSE' | 'TERMINÉ';

export type PartnerPricingPlan = 'WEEK_50K' | 'MONTH_150K' | 'CUSTOM';

export interface PartnerItem {
  id: string;
  name: string;
  subtitle?: string;
  whatsapp?: string;
  url?: string;
  logoDataUrl?: string;
  logoKey?: string;
  whatsappUrl?: string;
  active: boolean;
  status?: PartnerStatus;
  partnerPlan?: PartnerPricingPlan;
  partnerPriceCdf?: number;
  contractStartDate?: string;
  contractEndDate?: string;
  order: number;
  createdAt: string;
}

export interface ProblemRequest {
  id: string;
  requestNumber: string; // NAYO-DEM-001
  userId?: string;
  userName?: string;
  userMatricule?: string;
  clientUserId?: string;
  clientName?: string;
  clientMatricule?: string;
  whatsapp: string;
  province: string;
  commune: string;
  departmentId: string;
  departmentLabel: string;
  description: string;
  photosDataUrls: string[];
  conditionsAccepted: boolean;
  conditionsAcceptedAt?: string;
  status: 'NOUVEAU' | 'ENVOYÉ À L\'EXPERT' | 'RÉSOLU' | 'REFUSÉ';
  assignedProviderId?: string;
  assignedProviderName?: string;
  assignedProviderMatricule?: string;
  adminNote?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface RegistrationDraft {
  id: string;
  name: string;
  phone?: string;
  province?: string;
  commune?: string;
  accountChoice?: string;
  profession?: string;
  stepLabel?: string;
  createdAt?: string;
  updatedAt: string;
}

export type EspacePostType = 'DEMANDE' | 'VENTE' | 'TRAVAIL';

export interface EspaceComment {
  id: string;
  authorUserId: string;
  authorName: string;
  authorMatricule: string;
  text: string;
  isAssistant?: boolean;
  isAdmin?: boolean;
  createdAt: string;
}

export interface EspacePost {
  id: string;
  type: EspacePostType;
  authorUserId: string;
  authorName: string;
  authorMatricule: string;
  authorRole: string;
  authorPhone: string;
  province: string;
  commune: string;
  quartier?: string;
  title: string;
  description: string;
  priceCdf?: number | null;
  quantityLabel?: string;
  deliveryToday?: boolean;
  photoDataUrl?: string;
  videoUrl?: string;
  likes: string[];
  comments: EspaceComment[];
  pinned?: boolean;
  hidden?: boolean;
  reported?: boolean;
  status?: string;
  isPublished?: boolean;
  createdAt: string;
}

export interface WaitingDemand {
  id: string;
  userId?: string;
  userName: string;
  userMatricule?: string;
  userPhone: string;
  query: string;
  service: string;
  province: string;
  commune: string;
  urgent: boolean;
  status: 'En attente' | 'Prise en charge' | 'Résolue';
  acceptedByProviderId?: string;
  acceptedByProviderName?: string;
  createdAt: string;
}

export interface UrgentBroadcast {
  id: string;
  demandId: string;
  clientName: string;
  service: string;
  province: string;
  commune: string;
  targetProviderIds: string[];
  responses: Array<{
    providerId: string;
    providerName: string;
    providerMatricule: string;
    answer: 'OUI' | 'NON';
    respondedAt: string;
  }>;
  createdAt: string;
}

export interface TraceabilityEntry {
  id: string;
  traceNumber: string; // NAYO-TRC-XXX
  category: 'INSCRIPTION' | 'MESSAGE' | 'APPEL' | 'DEVIS' | 'FACTURE' | 'CV' | 'SOS' | 'MODERATION' | 'NETTOYAGE_60J' | 'PUB' | 'ABONNEMENT' | 'BLOCAGE';
  actorUserId?: string;
  actorName: string;
  actorMatricule?: string;
  actorPhone?: string;
  targetName?: string;
  targetMatricule?: string;
  province?: string;
  commune?: string;
  quartier?: string;
  avenue?: string;
  parcelNumber?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  summary: string;
  refCode?: string;
  createdAt: string;
}

export interface CallTraceEntry {
  id: string;
  callerUserId?: string;
  callerName: string;
  callerMatricule: string;
  targetProviderId?: string;
  targetName: string;
  targetMatricule: string;
  service: string;
  sourceBlock: string;
  createdAt: string;
}

export interface SosAlert {
  id: string;
  sosNumber: string; // NAYO-SOS-XXX
  userId: string;
  userName: string;
  userMatricule: string;
  userPhone: string;
  province: string;
  commune: string;
  quartier?: string;
  avenue?: string;
  parcelNumber?: string;
  gpsLat?: number | null;
  gpsLng?: number | null;
  mapsLink: string;
  reason: string;
  counterpartName?: string;
  counterpartMatricule?: string;
  counterpartPhone?: string;
  service?: string;
  quoteOrInvoiceRef?: string;
  recentMessages?: string[];
  status: 'OUVERT' | 'EN COURS' | 'RÉSOLU';
  createdAt: string;
}

export interface CvActivityLog {
  id: string;
  applicationId?: string;
  jobId: string;
  jobTitle: string;
  candidateName: string;
  candidateMatricule: string;
  companyId: string;
  companyName: string;
  action: 'ENVOYÉ' | 'CONSULTÉ' | 'CONTACTÉ';
  createdAt: string;
}

export interface MissingServiceRequestItem {
  id: string;
  label: string;
  count: number;
  lastCommune?: string;
  lastRequestedAt: string;
  addedToCatalog?: boolean;
}

export interface UxFeedbackItem {
  id: string;
  authorName: string;
  note: string;
  createdAt: string;
}

export interface AssistantMetrics {
  totalConversations: number;
  helpedCount: number;
  pendingDemandsCreated: number;
  voiceSearchCount?: number;
  photoSearchCount?: number;
  voiceRegisterCount?: number;
  missingServiceRequests?: MissingServiceRequestItem[];
  uxFeedbackNotes?: UxFeedbackItem[];
  lastUsedAt?: string;
}

export interface DailyNayoReport {
  dateLabel: string;
  summaryCounts: {
    clientsHelped: number;
    quotesAccepted: number;
    missingServicesCount: number;
    complaintsCount: number;
    praisedCount: number;
    callsLoggedCount: number;
    voiceSearchCount: number;
    photoSearchCount: number;
  };
  missingServices: MissingServiceRequestItem[];
  uxFeedback: UxFeedbackItem[];
  changesToday: Array<{ label: string; detail: string; at: string }>;
  praisedExperts: Array<{ providerId: string; name: string; matricule: string; rating: number; reviewCount: number }>;
  answerPrompt: string;
}

export interface AdminDailySeriesPoint {
  date: string;
  label: string;
  inscriptions: number;
  quotes: number;
}

export interface PlatformStats {
  totalClients: number;
  activeExperts: number;
  activeSellers: number;
  activeCompanies: number;
  pendingAccounts: number;
  totalRequests: number;
  activeSubscriptions: number;
  totalSubscriptionRevenueCdf: number;
  activeAdsCount: number;
  totalAdRevenueCdf: number;
  totalRevenueCdf: number;
  totalRevenueCdfOnly: number;
  totalRevenueUsd: number;
  totalRevenueEur: number;
  grandTotalConvertedCdf: number;
  validatedJobs: number;
  pendingJobs: number;
  totalApplications: number;
  openReports: number;
  waitingDemandsCount?: number;
  openSosCount?: number;
  totalInvoicesCount?: number;
  totalQuotesToday?: number;
  totalInvoicesToday?: number;
  invoicesRevenueCdf?: number;
  newTodayCount?: number;
  activeCvsCount?: number;
  assistantHelpedCount?: number;
  inactiveWarnedCount?: number;
  dispoProvidersCount?: number;
  voiceSearchCount?: number;
  photoSearchCount?: number;
  totalCallsLogged?: number;
  partnersCount?: number;
  problemRequestsCount?: number;
  openProblemRequestsCount?: number;
  expiringSoonCount?: number;
  incompleteDraftsCount?: number;
  totalMembersCount?: number;
  materialOrdersCount?: number;
  pendingMaterialOrdersCount?: number;
  machineryTotalCount?: number;
  machineryRentedCount?: number;
  contactMessagesCount?: number;
  newContactMessagesCount?: number;
  unreadAdminNotificationsCount?: number;
}

export interface ContactMessageRecord {
  id: string;
  messageNumber: string;
  clientUserId?: string;
  name: string;
  phone?: string;
  email?: string;
  commune: string;
  subject: string;
  message: string;
  status: 'NOUVEAU' | 'LU' | 'TRAITÉ';
  createdAt: string;
}

export type AdminNotificationType =
  | 'INSCRIPTION'
  | 'COMMANDE'
  | 'DEVIS'
  | 'RESERVATION'
  | 'CONTACT'
  | 'DEMANDE'
  | 'PAIEMENT'
  | 'MESSAGE'
  | 'ABONNEMENT'
  | 'CANDIDATURE'
  | 'OFFRE'
  | 'FACTURE'
  | 'RECLAMATION'
  | 'REMBOURSEMENT'
  | 'PUBLICATION_ATTENTE'
  | 'VENTE_CIEL_OUVERT'
  | 'EXPIRATION';

export type AdminNotificationChannelStatus = 'sent' | 'pending' | 'not_configured' | 'failed';

export type AdminNotificationTargetMenu =
  | 'members'
  | 'orders-market'
  | 'quotes'
  | 'machinery'
  | 'demandes-photo'
  | 'assistant';

export interface AdminNotificationItem {
  id: string;
  type: AdminNotificationType;
  dedupeKey?: string;
  title: string;
  summary: string;
  clientName: string;
  clientPhone?: string;
  commune?: string;
  refCode?: string;
  targetMenu: AdminNotificationTargetMenu;
  read: boolean;
  channels: {
    inApp: true;
    email: AdminNotificationChannelStatus;
    whatsapp: AdminNotificationChannelStatus;
  };
  createdAt: string;
}

export interface AdminNotificationChannelsConfig {
  emailConfigured: boolean;
  whatsappConfigured: boolean;
  founderEmailMasked?: string;
  whatsappTargetConfigured: boolean;
}

export interface FirestoreDemandeRecord {
  id: string;
  requestType: 'DEVIS' | 'COURSE' | 'SERVICE' | 'MATERIAUX';
  clientName: string;
  clientPhone?: string;
  providerId?: string;
  providerName?: string;
  serviceLabel?: string;
  commune: string;
  destinationText?: string;
  estimatedPriceCdf?: number;
  etaMinutes?: number;
  details?: string;
  status: 'EN_ATTENTE' | 'ACCEPTEE' | 'TERMINEE' | 'ANNULEE';
  createdAt: string;
}

export type TriageColor = 'VERT' | 'ORANGE' | 'ROUGE';

export interface OcrPaymentExtraction {
  matchedRef: boolean;
  extractedRef?: string;
  extractedAmountCdf?: number;
  senderName?: string;
  operator?: string;
  triageColor: TriageColor;
  confidenceNote: string;
}

export interface PaiementRecu {
  id: string;
  operator: string;
  transactionRef: string;
  amountCdf: number;
  senderPhone?: string;
  senderName?: string;
  recipientPhone?: string;
  receivedAtIso: string;
  rawSmsText?: string;
  source:
    | 'SMS_WEBHOOK'
    | 'MANUAL'
    | 'ADMIN_MANUAL'
    | 'validation_manuelle_admin'
    | 'stripe_webhook'
    | 'stripe_return_verify';
  createdAt: string;
  montant?: number;
  operateur?: string;
  reference?: string;
  numeroPayeur?: string;
  date?: string;
  heure?: string;
  rawMessage?: string;
  matchedAbonnementId?: string;
  telephonePaiement?: string;
  telephoneInscription?: string;
  referenceTransaction?: string;
  expertId?: string;
  nomExpert?: string;
  abonnementId?: string;
  dateValidation?: string;
}

export type ReclamationVerdict = 'VERTE' | 'ROUGE' | 'ORANGE' | 'VRAI' | 'FAUX';

export interface ReclamationRecord {
  id: string;
  providerId: string;
  providerName: string;
  providerPhone?: string;
  transactionRef: string;
  operator: string;
  amountCdf: number;
  proofDataUrl?: string;
  subscriberName?: string;
  submissionDate: string;
  verdict: ReclamationVerdict;
  adminVerdictNote?: string;
  reviewed: boolean;
  approved: boolean;
  createdAt: string;
  updatedAt?: string;
  searchQuery?: string;
  notes?: string;
}

export type CmsContentType = 'PRODUCT' | 'AD' | 'VIDEO' | 'ANNOUNCEMENT' | 'COMMERCIAL_SHEET';
export type CmsPublicStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type CmsMediaType = 'NONE' | 'PHOTO' | 'VIDEO' | 'MIXED';

export interface CmsPublicContent {
  id: string;
  contentType: CmsContentType;
  title: string;
  summary?: string;
  body?: string;
  category?: string;
  priceLabel?: string;
  ctaLabel?: string;
  ctaUrl?: string;
  whatsappLink?: string;
  mediaType?: CmsMediaType;
  mediaUrls: string[];
  thumbnailUrl?: string;
  storagePaths?: string[];
  tags?: string[];
  status: CmsPublicStatus;
  visibility: 'PUBLIC';
  pinnedTop?: boolean;
  order?: number;
  publishedAt?: string | null;
  archivedAt?: string | null;
  authorUid: string;
  createdAt?: string;
  updatedAt?: string;
}

export type VaultItemCategory =
  | 'CONFIDENTIAL_DOC'
  | 'ADMIN_SHEET'
  | 'CONTRACT'
  | 'FINANCE'
  | 'ARCHIVE'
  | 'MEDIA_PRIVATE';

export type VaultItemStatus = 'PRIVATE' | 'ARCHIVED';

export interface AdminPrivateVaultItem {
  id: string;
  title: string;
  category: VaultItemCategory;
  notes?: string;
  referenceCode?: string;
  storagePath?: string;
  fileName?: string;
  mimeType?: string;
  sizeBytes?: number;
  sha256?: string;
  tags?: string[];
  status: VaultItemStatus;
  visibility: 'ADMIN_ONLY';
  ownerUid: string;
  archivedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

// ---------------------------------------------------------------------------
// HIERARCHIE NAYOPRO (9 NIVEAUX), POSTES, CODES D'ACCES, RAPPORTS & PAIEMENTS
// ---------------------------------------------------------------------------
export type StaffHierarchyLevel = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9;

export type StaffRoleCode =
  | 'PATRON_FONDATEUR'
  | 'DIRECTEUR_ADJOINT'
  | 'SECRETAIRE_GENERALE'
  | 'DIRECTEUR_INTERNATIONAL'
  | 'DIRECTEUR_NATIONAL_RDC'
  | 'DIRECTEUR_PROVINCIAL'
  | 'DELEGUE_COMMERCIAL'
  | 'COMPTABLE_FINANCIER'
  | 'MARKETING'
  | 'RECEPTIONNISTE'
  | 'AGENT_TERRAIN';

export type StaffPostScope = 'NATIONAL' | 'INTERNATIONAL' | 'PROVINCIAL' | 'VILLE';

export interface StaffPostRecord {
  id: string;
  title: string;
  roleCode: StaffRoleCode;
  hierarchyLevel: StaffHierarchyLevel;
  scope: StaffPostScope;
  cityOrCountry: string;
  salaryCdf: number;
  salaryUsd?: number;
  description: string;
  slotsCount: number;
  status: 'VIDE' | 'OCCUPE' | 'DESACTIVE';
  assignedDossierId?: string;
  assignedEmployeeName?: string;
  assignedEmployeePhone?: string;
  currentAccessCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeDossier {
  id: string;
  postId: string;
  postTitle: string;
  roleCode: StaffRoleCode;
  hierarchyLevel: StaffHierarchyLevel;
  cityOrCountry: string;
  fullName: string;
  phone?: string;
  addressCommune: string;
  idDocumentDataUrl: string;
  cvFileDataUrl: string;
  cvFileName: string;
  educationLevel: string;
  careerDocsDataUrl?: string;
  careerDocsName?: string;
  bankAccountNumber?: string;
  status: 'ACTIF' | 'BLOQUE' | 'REVOQUE';
  hiredAt: string;
  updatedAt: string;
}

export interface PostAccessCodeRecord {
  id: string;
  postId: string;
  postTitle: string;
  dossierId: string;
  employeeName: string;
  roleCode: StaffRoleCode;
  hierarchyLevel: StaffHierarchyLevel;
  cityOrCountry: string;
  accessCode: string;
  sequenceNumber: number;
  status: 'ACTIF' | 'REVOQUE' | 'REMPLACE';
  lastLoginAt?: string;
  revokedAt?: string;
  revokedReason?: string;
  createdAt: string;
}

export interface EmployeeActivityLog {
  id: string;
  accessCode: string;
  dossierId: string;
  employeeName: string;
  roleCode: StaffRoleCode;
  cityOrCountry: string;
  actionType: 'CONNEXION' | 'CLIC' | 'ENVOI_RAPPORT' | 'DECONNEXION' | 'ACTION_METIER' | 'TENTATIVE_BLOQUEE';
  detail: string;
  createdAt: string;
}

export interface HierarchyReportRecord {
  id: string;
  authorDossierId: string;
  authorName: string;
  authorRoleCode: StaffRoleCode;
  authorLevel: StaffHierarchyLevel;
  cityOrCountry: string;
  targetRoleCode: StaffRoleCode;
  title: string;
  summary: string;
  metrics?: {
    clientsCount?: number;
    expertsTracked?: number;
    subscriptionsSold?: number;
    cashInCdf?: number;
    cashOutCdf?: number;
    missionsDone?: number;
  };
  photoProofDataUrl?: string;
  consolidatedReportIds?: string[];
  status: 'SOUMIS' | 'VU_SUPERVISEUR' | 'CONSOLIDE_SECRETAIRE' | 'VALIDE_PATRON' | 'REJETE_PATRON';
  patronFeedback?: string;
  validatedByPatronAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeePaymentRecord {
  id: string;
  dossierId: string;
  employeeName: string;
  postTitle: string;
  amountCdf: number;
  amountUsd?: number;
  paymentDate: string;
  motif: string;
  mode: 'Mobile Money' | 'Banque';
  proofOrReference: string;
  paidByPatronName: string;
  createdAt: string;
}

export type IdentityDocumentType =
  | 'CARTE_ELECTEUR'
  | 'CARTE_IDENTITE'
  | 'PASSEPORT'
  | 'PERMIS_TRAVAIL'
  | 'PERMIS_CONDUIRE';

export type DocumentAuthenticityVerdict =
  | 'DOCUMENT_AUTHENTIQUE'
  | 'DOCUMENT_NON_AUTHENTIQUE'
  | 'EN_ATTENTE_VERIFICATION_MANUELLE';

export interface DocumentAuthenticityResult {
  verdict: DocumentAuthenticityVerdict;
  confidence: number;
  message: string;
  signals: string[];
  checkedBy: 'CLIENT_HEURISTICS' | 'GEMINI_VISION' | 'HYBRID';
  checkedAt: string;
}

export interface IdentityVerificationRecord {
  id: string;
  userId?: string;
  providerId?: string;
  matricule?: string;
  fullName: string;
  phone: string;
  email?: string;
  accountType: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'EMPLOYE';
  province: string;
  commune: string;
  addressExact?: string;
  idDocType: IdentityDocumentType;
  idDocPhotoUrl: string;
  diplomaDocUrl?: string;
  diplomaAutoVerified?: boolean;
  authenticity: DocumentAuthenticityResult;
  status: 'EN_ATTENTE' | 'VALIDE' | 'REFUSE' | 'NOUVELLE_PHOTO_DEMANDEE';
  validatedByName?: string;
  validatedByRole?: string;
  validatedAt?: string;
  rejectionReason?: string;
  submittedAt: string;
  updatedAt: string;
}

export interface PatronDelegatedAuth {
  directeurAdjointCanValidateIds: boolean;
  secretaireCanPrepareIdList: boolean;
  delegueCanVerifyCityIds: boolean;
  updatedAt: string;
}

export interface PatronSecurityAlert {
  id: string;
  actorName: string;
  actorRoleCode: string;
  accessCode?: string;
  attemptedAction: string;
  severity: 'CRITIQUE' | 'HAUTE';
  createdAt: string;
  acknowledged: boolean;
}

export interface EmployeeSessionProfile {
  dossierId: string;
  postId: string;
  postTitle: string;
  employeeName: string;
  roleCode: StaffRoleCode;
  hierarchyLevel: StaffHierarchyLevel;
  cityOrCountry: string;
  accessCode: string;
  phone?: string;
  delegatedAuth: PatronDelegatedAuth;
  loginAt: string;
}

export type CielOuvertFormulaId = '2H' | '6H' | '10H' | '24H';

export interface CielOuvertFormulaLimits {
  maxPhotos: number;
  maxVideos: number;
  maxProducts?: number;
  maxLiveMinutes: number;
  liveAllowed?: boolean;
  bannerIncluded?: boolean;
  bannerLabel?: string;
  commissionPercent?: number;
}

export interface CielOuvertFormulaConfig {
  id: CielOuvertFormulaId;
  label: string;
  shortLabel: string;
  subtitle: string;
  durationLabel?: string;
  maxPhotos: number;
  maxVideos: number;
  maxProducts?: number;
  maxLiveMinutes: number;
  liveAllowed?: boolean;
  bannerIncluded?: boolean;
  bannerLabel?: string;
  commissionPercent?: number;
  durationHours?: number;
  description?: string;
  priceUsd: number;
  priceCdf: number;
  exchangeRateUsdToCdf?: number;
  sourceCurrency?: string;
  sourcePrice?: number;
  isMultiDayCapable: boolean;
}

export interface CielOuvertScheduleConfig {
  enabled: boolean;
  mode: 'OUVERT' | 'PROGRAMME' | 'FERME';
  dailyStartTime: string; // HH:MM (Kinshasa UTC+1)
  dailyEndTime: string;   // HH:MM (Kinshasa UTC+1, '00:00' = fin de journée 24:00)
  startDateIso: string;   // YYYY-MM-DD
  durationDays: number;   // 1, 2, 3...
  title: string;
  subtitle?: string;
  bannerText?: string;
  commissionPercent?: number;
  priceCurrency?: string; // ex: 'USD', 'EUR', 'CDF', 'XAF', ...
  formulaPriceCurrencies?: Record<CielOuvertFormulaId, string>;
  formulaPrices?: Record<CielOuvertFormulaId, number>;
  formulaPricesUsd: Record<CielOuvertFormulaId, number>;
  formulaLimits?: Record<CielOuvertFormulaId, CielOuvertFormulaLimits>;
  updatedAt: string;
  updatedBy?: string;
}

export interface CielOuvertMarketWindow {
  isOpen: boolean;
  status: 'OUVERT' | 'PROGRAMME_EN_COURS' | 'PROGRAMME_ATTENTE' | 'FERME';
  reason: string;
  kinshasaNowLabel: string;
  kinshasaDateIso: string;
  dailyStartTime: string;
  dailyEndTime: string;
  durationDays: number;
  currentDayIndex: number;
  remainingMinutesToday: number;
  windowEndAtIso?: string;
}

export interface CielOuvertProduct {
  id: string;
  name: string;
  priceCdf: number;
  description?: string;
  photoUrl?: string;
  stockQuantity: number | null; // null = illimité / non suivi, number >= 0 = suivi automatique
  soldQuantity: number;
  createdAt: string;
  updatedAt: string;
}

export interface CielOuvertVideoItem {
  id: string;
  title: string;
  videoUrl: string;
  createdAt: string;
}

export interface CielOuvertTableRecord {
  id: string;
  tableNumber: string;
  userId: string;
  providerId?: string;
  sellerName: string;
  sellerMatricule: string;
  sellerPhone: string;
  sellerEmail?: string;
  sellerPhotoUrl: string;
  voterCardRef: string;
  province: string;
  commune: string;
  formulaId: CielOuvertFormulaId;
  formulaLabel: string;
  durationDays: number;
  maxPhotos: number;
  maxVideos: number;
  maxProducts?: number;
  maxLiveMinutes: number;
  usedLiveMinutes: number;
  pricePaidUsd: number;
  pricePaidCdf: number;
  isFreeFounderReservation?: boolean;
  conditionsAccepted: boolean;
  conditionsAcceptedAt: string;
  operator?: string;
  transactionRef?: string;
  paymentStatus?: 'PAYÉ' | 'EN ATTENTE' | 'REFUSÉ';
  validatedAt?: string;
  validatedBy?: string;
  activationSource?: AccountActivationSource;
  status: 'EN ATTENTE' | 'ACTIF' | 'EXPIRE' | 'SUSPENDU';
  assignedAt: string;
  expiresAt: string;
  photos: string[];
  videos: CielOuvertVideoItem[];
  products: CielOuvertProduct[];
  likesCount: number;
  followersCount: number;
  followerUserIds: string[];
  isLiveNow?: boolean;
  liveStartedAt?: string | null;
  liveTitle?: string;
  trashedAt?: string | null;
  trashRetainUntil?: string | null;
  expiredReason?: string | null;
}

export interface CielOuvertOrderRecord {
  id: string;
  orderNumber: string;
  tableId: string;
  tableNumber: string;
  sellerUserId: string;
  sellerName: string;
  sellerMatricule?: string;
  sellerPhone?: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPriceCdf: number;
  totalAmountCdf: number;
  remainingAfterOrder: number | null;
  buyerUserId?: string;
  buyerName: string;
  buyerPhone: string;
  operator: string;
  transactionRef: string;
  paymentStatus: 'PAYÉ' | 'EN ATTENTE' | 'REFUSÉ';
  pickupCode: string; // e.g. NYP-482910
  codeStatus: 'VALIDE' | 'UTILISÉ';
  invoiceId: string;
  invoiceNumber: string;
  createdAt: string;
  paidAt: string;
  validatedAt?: string;
  validatedBy?: string;
  validationSource?: 'ADMIN_MANUAL' | 'AUTO_PAIEMENT';
  verifiedAt?: string;
  verifiedByName?: string;
}

export interface CielOuvertLiveComment {
  id: string;
  userId?: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface CielOuvertLiveSessionSummary {
  tableId: string;
  tableNumber: string;
  sellerName: string;
  sellerPhotoUrl: string;
  formulaId: CielOuvertFormulaId;
  title: string;
  isLive: boolean;
  viewerCount: number;
  likesCount: number;
  followersCount: number;
  startedAt: string;
  maxLiveMinutes: number;
  remainingSeconds: number;
}

export type ControlCenterCheckStatus = 'REUSSI' | 'ECHEC' | 'NON_VERIFIE';

export interface ControlCenterCheckItem {
  id: string;
  label: string;
  category: 'CONNEXION' | 'COLLECTIONS' | 'REGLES' | 'SESSION' | 'MEDIAS' | 'SERVEUR';
  status: ControlCenterCheckStatus;
  summary: string;
  detail?: string;
  reason?: string;
  latencyMs?: number;
  checkedAt: string;
}

export interface ControlCenterVerificationReport {
  checkedAt: string;
  checkedAtHeure: string;
  overallStatus: 'VERIFIE' | 'PARTIEL' | 'ECHEC' | 'NON_VERIFIE';
  passedCount: number;
  failedCount: number;
  unverifiedCount: number;
  totalCount: number;
  percentVerified: number;
  checks: ControlCenterCheckItem[];
  firebaseProjectId?: string;
  firestoreDatabaseId?: string;
}

export interface FirebaseSyncPreviewCollection {
  collection: string;
  label: string;
  recordCount: number;
  sampleIds: string[];
  overwriteScope: string;
}

export interface FirebaseSyncPreview {
  direction: string;
  sourceLabel: string;
  targetProjectId: string;
  targetDatabaseId: string;
  deletionPolicy: string;
  overwriteWarning: string;
  preSyncBackupRequired: boolean;
  totalRecordsToWrite: number;
  collections: FirebaseSyncPreviewCollection[];
  generatedAt: string;
}

export interface FirebaseSyncCollectionResult {
  collection: string;
  label: string;
  attempted: number;
  written: number;
  failed: number;
  verifiedReadable: boolean;
  errors: string[];
}

export interface FirebaseSyncExecutionReport {
  ok: boolean;
  executedAt: string;
  executedAtHeure: string;
  preSyncBackupFilename?: string;
  preSyncBackupVerified: boolean;
  totalAttempted: number;
  totalWritten: number;
  totalFailed: number;
  collections: FirebaseSyncCollectionResult[];
  errors: string[];
  summaryMessage: string;
}

export type FileVisibility = 'PUBLIC' | 'ADMIN_ONLY';

export type FileStorageProvider =
  | 'firebase_storage'
  | 'cloudinary'
  | 'server_media'
  | 'server_private'
  | 'inline_data';

export type FileSourceCategory =
  | 'cms_public'
  | 'admin_private_vault'
  | 'publicites'
  | 'produits_marche'
  | 'avatars'
  | 'kyc_verification'
  | 'paiements'
  | 'pieces_jointes'
  | 'server_private'
  | 'autre';

export interface FileMetadataRecord {
  id: string;
  title: string;
  fileName: string;
  sourceCategory: FileSourceCategory;
  visibility: FileVisibility;
  storageProvider: FileStorageProvider;
  storagePathOrUrl: string;
  mimeType: string;
  sizeBytes: number;
  sha256?: string;
  status: 'ACTIF' | 'CORBEILLE';
  ownerUserId?: string;
  isTest?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FileTrashRecord {
  id: string;
  fileName: string;
  title: string;
  originalSource: FileSourceCategory;
  originalDocId: string;
  storageProvider: FileStorageProvider;
  storagePathOrUrl?: string;
  secondaryUrls?: string[];
  mimeType?: string;
  sizeBytes?: number;
  sha256?: string;
  isPrivate: boolean;
  snapshotPayload?: Record<string, unknown>;
  status: 'TRASHED' | 'RESTORED';
  reason?: string;
  trashedAt: string;
  trashedBy: string;
  restoredAt?: string;
  isTest?: boolean;
}
