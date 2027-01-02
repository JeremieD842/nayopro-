import React, { useEffect, useState } from 'react';
import { validateStrictPhone } from '../../shared/phoneValidation.ts';
import {
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  LogOut,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  Navigation,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Star,
  Trash2,
  Truck,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  AD_PRICING,
  DRC_PROVINCE_CITIES,
  REGULATED_METIER_KEYWORDS,
  VEHICLE_METIER_KEYWORDS,
  isExpertVerifiedStrict,
} from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { resolveEffectiveSubscription } from '../lib/effectiveSubscription.ts';
import {
  DEFAULT_PUB_ZONE_PRICING,
  fetchBroadcastsOnline,
  fetchPubZonePricingOnline,
  formatHeureCongo,
  publishBillboardAdOnline,
  publishMaterialOnline,
  syncUserPhoneEverywhereOnline,
  uploadUserMediaToStorage,
  type BroadcastMessageRecord,
} from '../lib/firestoreSync.ts';
import {
  BILLBOARD_COUNTRY_OPTIONS,
  BILLBOARD_PROVINCE_OPTIONS,
  BILLBOARD_TOP_CITY_OPTIONS,
  resolveProvinceAndCountryFromCity,
} from '../lib/geoZone.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import {
  detectMaliciousPayload,
  detectPhishingOrScamUrl,
  sanitizeUserInput,
  validateSafeUploadFileName,
} from '../lib/security.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import {
  BILLBOARD_FILE_INPUT_ACCEPT,
  MAX_PHOTO_BYTES,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SECONDS,
  MEDIA_UPLOAD_LIMIT_BANNER,
  PHOTO_ONLY_INPUT_ACCEPT,
  validatePhotoFile,
  validateVideoFile,
} from '../lib/mediaUpload.ts';
import {
  MultiPrice,
  formatPriceInCurrency,
  formatSingleCurrency,
  getOperatorsForCurrency,
  useCurrency,
} from '../lib/currency.tsx';
import {
  computeRemainingCountdown,
  formatDateTimeExactCongo,
} from '../lib/currencyMath.ts';
import type {
  AdPlanDays,
  AdZoneCategory,
  BillboardAd,
  BillboardZonePricing,
  CurrencyCode,
  ExpertProfile,
  InvoiceRecord,
  JobApplication,
  JobOffer,
  MaterialItem,
  MaterialVisualKey,
  PaymentOperator,
  QuoteRequest,
  Review,
  SubscriptionPayment,
  UserAccount,
  WaitingDemand,
} from '../types.ts';
import { DrcLocationFields } from './DrcLocationFields.tsx';
import { InvoiceModal } from './InvoiceModal.tsx';
import { MatriculeCard } from './MatriculeCard.tsx';
import { NayoProtectionClaimsModule } from './NayoProtectionClaimsModule.tsx';
import { NayoWalletDebtModule } from './NayoWalletDebtModule.tsx';

interface ProviderCompanyDashboardProps {
  currentUser: UserAccount;
  adZonePricing?: BillboardZonePricing;
  onOpenSubscription: () => void;
  onViewPublicProfile: (provider: ExpertProfile) => void;
  onOpenJobsPublish: () => void;
  onOpenConversations?: () => void;
  onOpenSos?: () => void;
  onDataChanged: () => void;
  onUserUpdated?: (user: UserAccount) => void;
  onLogout: () => void;
  globalMessage?: { title: string; subtitle: string; enabled: boolean };
}

export const ProviderCompanyDashboard: React.FC<ProviderCompanyDashboardProps> = ({
  currentUser,
  adZonePricing: adZonePricingProp,
  onOpenSubscription,
  onViewPublicProfile,
  onOpenJobsPublish,
  onOpenConversations,
  onOpenSos,
  onDataChanged,
  onUserUpdated,
  onLogout,
  globalMessage,
}) => {
  const { currency: globalCurrency, formatTriple, rates } = useCurrency();
  const { lang, t, lightMode } = useLanguage();

  const dashboardCacheKey = `nayopro_provider_dashboard_cache_v1:${currentUser.id}`;
  const buildSessionFallbackProvider = (): ExpertProfile => {
    const inferredAccountType: 'PRESTATAIRE' | 'ENTREPRISE' =
      currentUser.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
    const inferredCategory =
      currentUser.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'EXPERT';
    const defaultCommune = currentUser.commune || 'Gombe';
    return {
      id: currentUser.providerId || currentUser.id,
      userId: currentUser.id,
      accountType: inferredAccountType,
      accountCategory: inferredCategory,
      matricule: currentUser.matricule,
      name: currentUser.name || currentUser.matricule || 'Compte NAYOPRO',
      profession: inferredCategory === 'ENTREPRISE' ? 'Entreprise' : 'Expert',
      departmentId: 'batiment',
      province: currentUser.province || 'Kinshasa',
      commune: defaultCommune,
      quartier: '',
      zones: [defaultCommune],
      phone: currentUser.phone || '',
      whatsapp: currentUser.phone || '',
      email: currentUser.email || '',
      priceCdf: null,
      priceLabel: '',
      description: '',
      rating: 0,
      reviewCount: 0,
      viewsCount: 0,
      requestsCount: 0,
      declaredRevenueCdf: 0,
      verified: false,
      availability: 'Disponible',
      subscriptionStatus: currentUser.subscriptionStatus || 'EN ATTENTE',
      subscriptionStartAt: currentUser.subscriptionStartAt ?? null,
      subscriptionEndAt: currentUser.subscriptionEndAt ?? null,
      subscriptionCategory: currentUser.subscriptionCategory,
      activationSource: currentUser.activationSource,
      avatarKey: 'batiment',
      avatarDataUrl: currentUser.avatarDataUrl,
      realizations: [],
      createdAt: currentUser.createdAt || new Date().toISOString(),
    };
  };

  const readCachedDashboard = (): {
    provider?: ExpertProfile;
    quotes?: QuoteRequest[];
    reviews?: Review[];
    payments?: SubscriptionPayment[];
    jobs?: JobOffer[];
    applications?: JobApplication[];
    products?: MaterialItem[];
    ads?: BillboardAd[];
    urgentDemands?: WaitingDemand[];
    invoices?: InvoiceRecord[];
    savedAt?: string;
  } | null => {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return null;
      const raw = window.localStorage.getItem(dashboardCacheKey);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  };

  const initialCached = readCachedDashboard();
  const [provider, setProvider] = useState<ExpertProfile>(
    () => initialCached?.provider || buildSessionFallbackProvider()
  );
  const [quotes, setQuotes] = useState<QuoteRequest[]>(() => initialCached?.quotes || []);
  const [reviews, setReviews] = useState<Review[]>(() => initialCached?.reviews || []);
  const [payments, setPayments] = useState<SubscriptionPayment[]>(() => initialCached?.payments || []);
  const [jobs, setJobs] = useState<JobOffer[]>(() => initialCached?.jobs || []);
  const [applications, setApplications] = useState<JobApplication[]>(() => initialCached?.applications || []);
  const [products, setProducts] = useState<MaterialItem[]>(() => initialCached?.products || []);
  const [ads, setAds] = useState<BillboardAd[]>(() => initialCached?.ads || []);
  const [urgentDemands, setUrgentDemands] = useState<WaitingDemand[]>(() => initialCached?.urgentDemands || []);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>(() => initialCached?.invoices || []);
  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [weakConnFallback, setWeakConnFallback] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(initialCached?.savedAt || null);
  const [previewCvApp, setPreviewCvApp] = useState<JobApplication | null>(null);
  const [broadcasts, setBroadcasts] = useState<BroadcastMessageRecord[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  // Bouton JE SUIS DISPO MAINTENANT
  const [dispoCommune, setDispoCommune] = useState(currentUser.commune || 'Gombe');
  const [dispoProfession, setDispoProfession] = useState('');
  const [dispoDuration, setDispoDuration] = useState<'1h' | '3h' | "Aujourd'hui">("Aujourd'hui");
  const [dispoCanTravel, setDispoCanTravel] = useState(true);
  const [dispoStockCommune, setDispoStockCommune] = useState(currentUser.commune || 'Gombe');
  const [dispoStockQty, setDispoStockQty] = useState('');
  const [dispoDeliverToday, setDispoDeliverToday] = useState(true);
  const [dispoSaving, setDispoSaving] = useState(false);
  const [dispoFeedback, setDispoFeedback] = useState<string | null>(null);

  // Formulaire Réponse Devis (RÉPONDRE AVEC UN DEVIS)
  const [replyQuoteId, setReplyQuoteId] = useState<string | null>(null);
  const [replyDesc, setReplyDesc] = useState('');
  const [replyQty, setReplyQty] = useState('1');
  const [replyUnitCdf, setReplyUnitCdf] = useState('');
  const [replyTotalCdf, setReplyTotalCdf] = useState('');
  const [replyDate, setReplyDate] = useState('2026-11-30');
  const [replyLoading, setReplyLoading] = useState(false);
  const [replyFeedback, setReplyFeedback] = useState<string | null>(null);

  // Émission facture manuelle avec photos Après
  const [invoiceQuoteTarget, setInvoiceQuoteTarget] = useState<QuoteRequest | null>(null);
  const [invAmountCdf, setInvAmountCdf] = useState('');
  const [invPaymentMethod, setInvPaymentMethod] = useState('M-Pesa');
  const [invAfterPhotos, setInvAfterPhotos] = useState<string[]>([]);
  const [invCreating, setInvCreating] = useState(false);

  const [newOfferText, setNewOfferText] = useState('');

  // Formulaire "Publier ma Pub" (3 Catégories : PAR PROVINCE / PAR PAYS / INTERNATIONAL — CDF uniquement)
  const [showAdForm, setShowAdForm] = useState(false);
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adLien, setAdLien] = useState('');
  const [adZoneCategory, setAdZoneCategory] = useState<AdZoneCategory>('PROVINCE');
  const [adSecretProvince, setAdSecretProvince] = useState(currentUser.province || 'Kinshasa');
  const [adSecretCountry, setAdSecretCountry] = useState('RDC');
  const [adSecretCity, setAdSecretCity] = useState(currentUser.commune || 'Kinshasa');
  const [adZonePricingState, setAdZonePricingState] = useState<BillboardZonePricing>(
    adZonePricingProp || DEFAULT_PUB_ZONE_PRICING
  );
  const [adDuration, setAdDuration] = useState<AdPlanDays>(7);
  const [adCurrency, setAdCurrency] = useState<CurrencyCode>('CDF');
  const [adOperator, setAdOperator] = useState<PaymentOperator>('M-Pesa');
  const [adTxRef, setAdTxRef] = useState('');
  const [adPhotoDataUrl, setAdPhotoDataUrl] = useState<string | undefined>(undefined);
  const [adPhotoName, setAdPhotoName] = useState('');
  const [adVideoUrl, setAdVideoUrl] = useState<string | undefined>(undefined);
  const [adVideoName, setAdVideoName] = useState('');
  const [adMediaUploading, setAdMediaUploading] = useState(false);
  const [adMediaProgress, setAdMediaProgress] = useState(0);
  const [adMediaStatus, setAdMediaStatus] = useState('');
  const [adProofName, setAdProofName] = useState('');
  const [adProofDataUrl, setAdProofDataUrl] = useState<string | undefined>(undefined);
  const [adSubmitting, setAdSubmitting] = useState(false);
  const [adError, setAdError] = useState<string | null>(null);
  const [adSuccess, setAdSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (adZonePricingProp) {
      setAdZonePricingState(adZonePricingProp);
    }
  }, [adZonePricingProp]);

  useEffect(() => {
    fetchPubZonePricingOnline()
      .then((pricing) => {
        if (pricing) setAdZonePricingState(pricing);
      })
      .catch(() => {});
  }, []);

  const selectedAdZonePriceCdf =
    adZoneCategory === 'INTERNATIONAL'
      ? adZonePricingState.priceInternationalCdf
      : adZoneCategory === 'PAYS'
        ? adZonePricingState.pricePaysCdf
        : adZonePricingState.priceProvinceCdf;

  const handleSelectAdCurrency = (next: CurrencyCode) => {
    setAdCurrency(next);
    const ops = getOperatorsForCurrency(next);
    if (!ops.includes(adOperator)) {
      setAdOperator(ops[0]);
    }
  };

  // Publication & Modification produit Marché + Location Engin / Salle
  const [prodName, setProdName] = useState('');
  const [prodUnit, setProdUnit] = useState('50 kg');
  const [prodPrice, setProdPrice] = useState('');
  const [prodProvince, setProdProvince] = useState(currentUser.province || 'Kinshasa');
  const [prodCommune, setProdCommune] = useState(currentUser.commune || 'Gombe');
  const [prodStockQty, setProdStockQty] = useState('');
  const [prodDeliverToday, setProdDeliverToday] = useState(true);
  const [prodIsRental, setProdIsRental] = useState(false);
  const [prodHourCdf, setProdHourCdf] = useState('');
  const [prodDayCdf, setProdDayCdf] = useState('');
  const [prodCautionCdf, setProdCautionCdf] = useState('');
  const [prodVisual, setProdVisual] = useState<MaterialVisualKey>('ciment');
  const [prodDesc, setProdDesc] = useState('');
  const [prodError, setProdError] = useState<string | null>(null);
  const [prodSuccess, setProdSuccess] = useState<string | null>(null);
  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [editProdPrice, setEditProdPrice] = useState('');
  const [editProdStock, setEditProdStock] = useState('');

  // Niveau 2 Vérification Expert / Vendeur
  const [showL2Form, setShowL2Form] = useState(false);
  const [l2WorkPhotos, setL2WorkPhotos] = useState<string[]>([]);
  const [l2IdDoc, setL2IdDoc] = useState<string | undefined>(undefined);
  const [l2Video, setL2Video] = useState<string | undefined>(undefined);
  const [l2RegCert, setL2RegCert] = useState<string | undefined>(undefined);
  const [l2VehicleDoc, setL2VehicleDoc] = useState<string | undefined>(undefined);
  const [l2Saving, setL2Saving] = useState(false);
  const [l2Feedback, setL2Feedback] = useState<string | null>(null);

  const [locProvince, setLocProvince] = useState(currentUser.province || 'Kinshasa');
  const [locCommune, setLocCommune] = useState(currentUser.commune || 'Gombe');
  const [locQuartier, setLocQuartier] = useState('');
  const [locPhone, setLocPhone] = useState(currentUser.phone || '');
  const [locGpsMsg, setLocGpsMsg] = useState<string | null>(null);

  const loadDashboard = () => {
    setRefreshing(true);
    setWeakConnFallback(false);
    let settled = false;
    const hardTimeoutId = window.setTimeout(() => {
      if (!settled) {
        setRefreshing(false);
        setWeakConnFallback(true);
      }
    }, 6500);

    api
      .getProviderDashboard()
      .then((res) => {
        settled = true;
        window.clearTimeout(hardTimeoutId);
        const syncedAt = new Date().toISOString();
        setProvider(res.provider);
        setLocProvince(res.provider.province || currentUser.province || 'Kinshasa');
        setLocCommune(res.provider.commune || 'Gombe');
        setProdProvince(res.provider.province || currentUser.province || 'Kinshasa');
        setProdCommune(res.provider.commune || 'Gombe');
        setLocQuartier(res.provider.quartier || '');
        setLocPhone(res.provider.phone || currentUser.phone || '');
        setDispoCommune(res.provider.currentCommune || res.provider.commune || 'Gombe');
        setDispoProfession(res.provider.profession || '');
        setDispoCanTravel(res.provider.canTravel !== false);
        setDispoStockCommune(res.provider.stockCommune || res.provider.commune || 'Gombe');
        setDispoStockQty(res.provider.stockQuantityLabel || '');
        setDispoDeliverToday(res.provider.deliveryToday !== false);
        setQuotes(res.quotes);
        setReviews(res.reviews);
        setPayments(res.payments);
        setJobs(res.jobs);
        setApplications(res.applications);
        setProducts(res.products);
        setAds(res.ads || []);
        setUrgentDemands(res.urgentDemands || []);
        if (Array.isArray(res.invoices)) {
          setInvoices(res.invoices);
        }
        setWeakConnFallback(false);
        setLastSyncedAt(syncedAt);
        try {
          window.localStorage.setItem(
            dashboardCacheKey,
            JSON.stringify({
              provider: res.provider,
              quotes: res.quotes,
              reviews: res.reviews,
              payments: res.payments,
              jobs: res.jobs,
              applications: res.applications,
              products: res.products,
              ads: res.ads || [],
              urgentDemands: res.urgentDemands || [],
              invoices: Array.isArray(res.invoices) ? res.invoices : undefined,
              savedAt: syncedAt,
            })
          );
        } catch {
          // ignore quota errors
        }
      })
      .catch(() => {
        settled = true;
        window.clearTimeout(hardTimeoutId);
        setWeakConnFallback(true);
      })
      .finally(() => {
        setRefreshing(false);
      });

    // Factures chargées indépendamment pour ne jamais bloquer le tableau de bord
    api
      .getMyInvoices()
      .then((invRes) => {
        if (Array.isArray(invRes.invoices)) {
          setInvoices(invRes.invoices);
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    const cached = readCachedDashboard();
    setProvider(cached?.provider || buildSessionFallbackProvider());
    if (cached?.quotes) setQuotes(cached.quotes);
    if (cached?.reviews) setReviews(cached.reviews);
    if (cached?.payments) setPayments(cached.payments);
    if (cached?.jobs) setJobs(cached.jobs);
    if (cached?.applications) setApplications(cached.applications);
    if (cached?.products) setProducts(cached.products);
    if (cached?.ads) setAds(cached.ads);
    if (cached?.urgentDemands) setUrgentDemands(cached.urgentDemands);
    if (cached?.invoices) setInvoices(cached.invoices);
    setLastSyncedAt(cached?.savedAt || null);
    loadDashboard();

    // En Mode Léger 2G, on donne la priorité au tableau de bord avant les annonces secondaires
    if (lightMode) {
      return;
    }
    let active = true;
    Promise.all([
      fetchBroadcastsOnline().catch(() => [] as BroadcastMessageRecord[]),
      api
        .getPublicBroadcasts()
        .then((r) => r.broadcasts || [])
        .catch(() => [] as BroadcastMessageRecord[]),
    ])
      .then(([fsBc, apiBc]) => {
        if (!active) return;
        const merged = new Map<string, BroadcastMessageRecord>();
        [...fsBc, ...apiBc].forEach((b) => {
          if (!b?.message) return;
          const key = b.id || `${b.sender}:${b.message.slice(0, 40)}`;
          if (!merged.has(key)) merged.set(key, b);
        });
        setBroadcasts(
          Array.from(merged.values()).sort(
            (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
          )
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser.id, lightMode]);

  const handleToggleDispo = async (nextActive: boolean) => {
    if (!provider) return;
    await runLocked('prov-dispo', async () => {
      setDispoSaving(true);
      setDispoFeedback(null);
      try {
        const res = await api.setDispo({
          dispoNow: nextActive,
          currentCommune: dispoCommune,
          currentProvince: locProvince,
          dispoMetier: dispoProfession || provider.profession,
          duration: dispoDuration === "Aujourd'hui" ? 'today' : dispoDuration,
          canTravel: dispoCanTravel,
          stockCommune: dispoStockCommune,
          stockQuantityLabel: dispoStockQty,
          deliveryToday: dispoDeliverToday,
        });
        setProvider(res.provider);
        setDispoFeedback(
          nextActive
            ? tx(
                lang,
                `Vous êtes maintenant DISPO à ${dispoCommune} (${dispoDuration}) et visible en Vert sur la carte !`,
                `Ozali sikoyo DISPO na ${dispoCommune} (${dispoDuration === "Aujourd'hui" ? 'Lelo' : dispoDuration}) mpe ozali komonana na Vert na carte !`,
                `You are now AVAILABLE in ${dispoCommune} (${dispoDuration === "Aujourd'hui" ? 'Today' : dispoDuration}) and visible in Green on the map!`,
                `Sasa unapatikana ${dispoCommune} (${dispoDuration === "Aujourd'hui" ? 'Leo' : dispoDuration}) na unaonekana kwa Kijani kwenye ramani!`
              )
            : tx(lang, 'Mode DISPO désactivé.', 'Mode DISPO ekangami.', 'AVAILABLE mode disabled.', 'Hali ya upatikanaji imezimwa.')
        );
        onDataChanged();
      } catch (err) {
        setDispoFeedback(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur mise à jour DISPO.', 'Libunga na bobongisi DISPO.', 'Error updating availability.', 'Hitilafu ya kusasisha upatikanaji.')
        );
      } finally {
        setDispoSaving(false);
      }
    });
  };

  const handleToggleSimpleAvailability = async () => {
    if (!provider) return;
    await runLocked('prov-avail-simple', async () => {
      const isCurrentlyAvailable = provider.availability === 'Disponible' || Boolean(provider.dispoNow);
      const nextAvail: 'Disponible' | 'Occupé' = isCurrentlyAvailable ? 'Occupé' : 'Disponible';
      setDispoSaving(true);
      setDispoFeedback(null);
      try {
        const res = await api.updateAvailability(nextAvail);
        setProvider(res.provider);
        setDispoFeedback(
          nextAvail === 'Disponible'
            ? `${t.proAvailableToggleOn} — ${tx(lang, 'visible en Vert sur la carte.', 'ozali komonana na Vert na carte.', 'visible in Green on the map.', 'unaonekana kwa Kijani kwenye ramani.')}`
            : t.proAvailableToggleOff
        );
        onDataChanged();
      } catch (err) {
        setDispoFeedback(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur mise à jour disponibilité.', 'Libunga na bobongisi disponibilité.', 'Error updating availability.', 'Hitilafu ya kusasisha upatikanaji.')
        );
      } finally {
        setDispoSaving(false);
      }
    });
  };

  const handleRespondUrgentDemand = async (demandId: string, answer: 'OUI' | 'NON') => {
    await runLocked(`prov-demand-${demandId}`, async () => {
      try {
        const res = await api.respondToDemand(demandId, answer);
        setUrgentDemands((prev) => prev.map((d) => (d.id === demandId ? res.demand : d)));
      } catch {
        // silent
      }
    });
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = locPhone.trim();
    const phoneCheck = validateStrictPhone(cleanPhone, { required: false });
    if (!phoneCheck.ok) {
      setLocGpsMsg(phoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19');
      return;
    }
    const canonicalPhone = phoneCheck.canonical;
    await runLocked('prov-save-loc', async () => {
      try {
        const res = await api.updateProviderProfile({
          province: locProvince,
          commune: locCommune,
          quartier: locQuartier,
          phone: canonicalPhone,
        });
        setProvider(res.provider);
        setLocPhone(res.provider.phone || cleanPhone);
        if (res.user) {
          onUserUpdated?.(res.user);
        }
        await syncUserPhoneEverywhereOnline({
          userId: currentUser.id,
          providerId: res.provider.id,
          accountCategory: res.provider.accountCategory,
          phone: res.provider.phone || cleanPhone,
        }).catch(() => {});
        setLocGpsMsg(
          tx(
            lang,
            'Coordonnées, Téléphone / Mobile Money et Localisation enregistrés et synchronisés.',
            'Nimero mpe esika ebombami.',
            'Phone, Mobile Money and Location saved and synced.',
            'Simu na eneo vimehifadhiwa.'
          )
        );
        onDataChanged();
      } catch (err) {
        setLocGpsMsg(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.');
      }
    });
  };

  const handleShareGpsDashboard = () => {
    if (!('geolocation' in navigator)) {
      setLocGpsMsg(
        tx(lang, 'GPS non supporté par ce navigateur.', 'GPS esalaka te na navigateur oyo.', 'GPS is not supported by this browser.', 'GPS haitegemezwi na kivinjari hiki.')
      );
      return;
    }
    void runLocked('prov-gps', async () => {
      setLocGpsMsg(
        tx(lang, 'Capture de votre position GPS...', 'Ezali kozwa esika na yo ya GPS...', 'Capturing your GPS location...', 'Inakamata eneo lako la GPS...')
      );
      await new Promise<void>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            try {
              const res = await api.updateProviderProfile({
                province: locProvince,
                commune: locCommune,
                quartier: locQuartier,
                gpsLat: Number(pos.coords.latitude.toFixed(5)),
                gpsLng: Number(pos.coords.longitude.toFixed(5)),
              });
              setProvider(res.provider);
              setLocGpsMsg(
                tx(
                  lang,
                  'Position GPS mise à jour ! Seul votre quartier est visible aux clients.',
                  'Esika ya GPS ebongisami ! Kaka quartier na yo nde ekomonana epai ya bakiliya.',
                  'GPS location updated! Only your neighborhood is visible to clients.',
                  'Eneo la GPS limesasishwa! Mtaa wako pekee ndio unaoonekana kwa wateja.'
                )
              );
              onDataChanged();
            } catch {
              setLocGpsMsg(
                tx(lang, 'Erreur enregistrement position GPS.', 'Libunga na kobomba esika ya GPS.', 'Error saving GPS location.', 'Hitilafu ya kuhifadhi eneo la GPS.')
              );
            } finally {
              resolve();
            }
          },
          () => {
            setLocGpsMsg(
              tx(lang, "Impossible d'accéder au GPS sur cet appareil.", 'Ekoki kozwa GPS te na telefone oyo.', 'Unable to access GPS on this device.', 'Imeshindikana kufikia GPS kwenye kifaa hiki.')
            );
            resolve();
          },
          { enableHighAccuracy: true, timeout: 10000 }
        );
      });
    });
  };

  const handleSendQuoteProposal = async (e: React.FormEvent, q: QuoteRequest) => {
    e.preventDefault();
    const nextErrs: Record<string, string> = {};
    let firstId = '';
    if (!replyDesc.trim()) {
      nextErrs[`replyDesc_${q.id}`] = tx(
        lang,
        'Précisez les détails de la prestation.',
        'Limbola makambo ya mosala oyo.',
        'Specify service details.',
        'Bainisha maelezo ya huduma.'
      );
      if (!firstId) firstId = `prov-reply-desc-${q.id}`;
    }
    const totalNum = Number(replyTotalCdf) || Number(replyUnitCdf);
    if (!Number.isFinite(totalNum) || totalNum <= 0) {
      nextErrs[`replyTotal_${q.id}`] = tx(
        lang,
        'Indiquez un prix total valide en CDF.',
        'Koma ntalo ya solo na CDF.',
        'Enter a valid total price in CDF.',
        'Weka bei halali ya jumla kwa CDF.'
      );
      if (!firstId) firstId = `prov-reply-total-${q.id}`;
    }
    if (firstId) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrs }));
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, [`replyDesc_${q.id}`]: '', [`replyTotal_${q.id}`]: '' }));
    await runLocked(`prov-quote-reply-${q.id}`, async () => {
      setReplyLoading(true);
      setReplyFeedback(null);
      try {
        const total = Number(replyTotalCdf) || Number(replyUnitCdf) || 50000;
        const unit = Number(replyUnitCdf) || total;
        const res = await api.respondToQuote(q.id, {
          description: replyDesc.trim() || q.service,
          quantity: Number(replyQty) || 1,
          unitPriceCdf: unit,
          totalCdf: total,
          estimatedDate: replyDate,
        });
        setQuotes((prev) => prev.map((item) => (item.id === q.id ? res.quote : item)));
        setReplyQuoteId(null);
        setReplyDesc('');
        setReplyUnitCdf('');
        setReplyTotalCdf('');
        setReplyFeedback(
          tx(
            lang,
            `Proposition envoyée au client pour ${q.quoteNumber || q.id} !`,
            `Devis etindami epai ya mokiliya pona ${q.quoteNumber || q.id} !`,
            `Proposal sent to client for ${q.quoteNumber || q.id}!`,
            `Ofa imetumwa kwa mteja kwa ${q.quoteNumber || q.id}!`
          )
        );
      } catch (err) {
        setReplyFeedback(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur envoi devis.', 'Libunga na kotinda devis.', 'Error sending quote.', 'Hitilafu ya kutuma makadirio.')
        );
      } finally {
        setReplyLoading(false);
      }
    });
  };

  const handleCreateOfficialInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invoiceQuoteTarget) return;
    const parsedAmt = Number(invAmountCdf);
    if (!Number.isFinite(parsedAmt) || parsedAmt < 1000) {
      setFieldErrors((prev) => ({
        ...prev,
        invAmount: tx(lang, 'Montant minimum 1 000 CDF requis.', 'Mbongo ya nse 1 000 CDF esengeli.', 'Minimum amount 1,000 CDF required.', 'Kiasi cha chini 1,000 CDF kinahitajika.'),
      }));
      focusAndShakeField('prov-inv-amount');
      return;
    }
    setFieldErrors((prev) => ({ ...prev, invAmount: '' }));
    await runLocked('prov-inv-create', async () => {
      setInvCreating(true);
      try {
        const res = await api.createInvoice({
          quoteId: invoiceQuoteTarget.id,
          amountCdf: parsedAmt,
          paymentMethod: invPaymentMethod,
          afterPhotos: invAfterPhotos,
        });
        setInvoices((prev) => [res.invoice, ...prev]);
        setInvoiceQuoteTarget(null);
        setInvAmountCdf('');
        setInvAfterPhotos([]);
        setSelectedInvoice(res.invoice);
        loadDashboard();
      } catch {
        // silent
      } finally {
        setInvCreating(false);
      }
    });
  };

  const handleQuoteStatus = async (q: QuoteRequest, status: 'Acceptée' | 'Terminée' | 'Refusée') => {
    await runLocked(`prov-quote-status-${q.id}`, async () => {
      const revenue = status === 'Terminée' ? provider?.priceCdf || 50000 : undefined;
      const res = await api.updateQuoteStatus(q.id, status, revenue);
      setQuotes((prev) => prev.map((item) => (item.id === q.id ? res.quote : item)));
      setProvider(res.provider);
    });
  };

  const handleApplicationDecision = async (appId: string, status: 'Acceptée' | 'Refusée') => {
    await runLocked(`prov-app-${appId}-${status}`, async () => {
      const res = await api.updateApplicationStatus(appId, status);
      setApplications((prev) => prev.map((a) => (a.id === appId ? res.application : a)));
    });
  };

  const handleOpenCvWithLog = (app: JobApplication) => {
    setPreviewCvApp(app);
    void api.logCvActivity(app.id, 'CONSULTÉ').catch(() => {});
  };

  const handleDownloadCandidateCv = async (app: JobApplication) => {
    if (!app.cvDataUrl) return;
    await runLocked(
      'prov-cv-dl',
      async () => {
        const a = document.createElement('a');
        a.href = app.cvDataUrl!;
        a.download = app.cvFileName || 'cv-candidat.pdf';
        document.body.appendChild(a);
        a.click();
        a.remove();
      },
      { minSpinnerMs: 280 }
    );
  };

  const handleContactCvWithLog = (app: JobApplication) => {
    void api.logCvActivity(app.id, 'CONTACTÉ').catch(() => {});
  };

  const handleAddCommercialOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!provider) return;
    if (!newOfferText.trim()) {
      setFieldErrors((prev) => ({
        ...prev,
        offerText: tx(lang, 'Veuillez écrire une offre commerciale.', 'Koma offre moko ya mombongo.', 'Please write a commercial offer.', 'Tafadhali andika ofa ya kibiashara.'),
      }));
      focusAndShakeField('prov-offer-text');
      return;
    }
    setFieldErrors((prev) => ({ ...prev, offerText: '' }));
    await runLocked('prov-offer-add', async () => {
      const updatedOffers = [...(provider.commercialOffers || []), newOfferText.trim()];
      const res = await api.updateProviderProfile({ commercialOffers: updatedOffers });
      setProvider(res.provider);
      setNewOfferText('');
    });
  };

  const handlePublishProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setProdError(null);
    setProdSuccess(null);
    const nextErrs: Record<string, string> = {};
    let firstId = '';
    if (!prodName.trim() || prodName.trim().length < 2) {
      nextErrs.prodName = tx(lang, 'Indiquez le nom du produit ou matériel.', 'Koma kombo ya eloko to bisaleli.', 'Enter product or equipment name.', 'Weka jina la bidhaa au kifaa.');
      if (!firstId) firstId = 'prov-prod-name';
    }
    if (!Number(prodPrice) || Number(prodPrice) <= 0) {
      nextErrs.prodPrice = tx(lang, 'Indiquez un prix valide en CDF.', 'Koma ntalo ya solo na CDF.', 'Enter a valid price in CDF.', 'Weka bei halali kwa CDF.');
      if (!firstId) firstId = 'prov-prod-price';
    }
    if (firstId) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrs }));
      setProdError(Object.values(nextErrs)[0]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, prodName: '', prodPrice: '' }));
    await runLocked('prov-prod-publish', async () => {
      try {
        const res = await api.createSellerProduct({
          name: prodName,
          unit: prodUnit,
          priceCdf: Number(prodPrice),
          province: prodProvince,
          commune: prodCommune,
          stockCommune: prodCommune,
          stockQuantityLabel: prodStockQty.trim() || undefined,
          canDeliverToday: prodDeliverToday,
          isRental: prodIsRental,
          pricePerHourCdf: prodIsRental && Number(prodHourCdf) > 0 ? Number(prodHourCdf) : undefined,
          pricePerDayCdf: prodIsRental && Number(prodDayCdf) > 0 ? Number(prodDayCdf) : undefined,
          cautionCdf: prodIsRental && Number(prodCautionCdf) > 0 ? Number(prodCautionCdf) : undefined,
          visualKey: prodVisual,
          description: prodDesc,
        });
        await publishMaterialOnline(res.material, { isPublicSellerPost: true });
        setProducts((prev) => [res.material, ...prev]);
        setProdName('');
        setProdPrice('');
        setProdDesc('');
        setProdStockQty('');
        setProdHourCdf('');
        setProdDayCdf('');
        setProdCautionCdf('');
        setProdSuccess(`${tx(lang, 'Enregistré dans Firestore', 'Ebombami na Firestore', 'Saved in Firestore', 'Imehifadhiwa kwenye Firestore')} - ${formatHeureCongo()}`);
        onDataChanged();
      } catch (err) {
        setProdError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Impossible de publier le produit pour le moment.', 'Ekoki kotia eloko te sikoyo.', 'Unable to publish product right now.', 'Imeshindikana kuchapisha bidhaa kwa sasa.')
        );
      }
    });
  };

  const handleSaveProductEdit = async (id: string) => {
    await runLocked(`prov-prod-edit-${id}`, async () => {
      try {
        const res = await api.updateSellerProduct(id, {
          priceCdf: Number(editProdPrice) || undefined,
          stockQuantityLabel: editProdStock.trim(),
        });
        setProducts((prev) => prev.map((m) => (m.id === id ? res.material : m)));
        setEditingProdId(null);
        onDataChanged();
      } catch (err) {
        setProdError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur modification produit.', 'Libunga na kobongola eloko.', 'Error updating product.', 'Hitilafu ya kusasisha bidhaa.')
        );
      }
    });
  };

  const handleDeleteProduct = async (id: string) => {
    await runLocked(`prov-prod-del-${id}`, async () => {
      try {
        await api.deleteSellerProduct(id);
        setProducts((prev) => prev.filter((m) => m.id !== id));
        onDataChanged();
      } catch (err) {
        setProdError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur suppression produit.', 'Libunga na kolongola eloko.', 'Error deleting product.', 'Hitilafu ya kufuta bidhaa.')
        );
      }
    });
  };

  const handleConfirmPaymentDirect = async (q: QuoteRequest) => {
    await runLocked(`prov-pay-direct-${q.id}`, async () => {
      try {
        const res = await api.confirmQuotePayment(q.id, { paymentMethod: 'Espèces' });
        setInvoices((prev) => [res.invoice, ...prev]);
        setSelectedInvoice(res.invoice);
        loadDashboard();
      } catch (err) {
        setReplyFeedback(
          err instanceof Error
            ? err.message
            : tx(lang, 'Impossible de confirmer le paiement.', 'Ekoki kondima lifuti te.', 'Unable to confirm payment.', 'Imeshindikana kuthibitisha malipo.')
        );
      }
    });
  };

  const handleSubmitLevel2 = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('prov-l2-submit', async () => {
      setL2Saving(true);
      setL2Feedback(null);
      try {
        const res = await api.submitLevel2Verification({
          workPhotos: l2WorkPhotos,
          idDocumentDataUrl: l2IdDoc,
          verificationVideoDataUrl: l2Video,
          regulatedCertDataUrl: l2RegCert,
          vehicleDocsDataUrl: l2VehicleDoc,
        });
        setProvider(res.provider);
        setL2Feedback(res.message);
        setShowL2Form(false);
        onDataChanged();
      } catch (err) {
        setL2Feedback(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur envoi Niveau 2.', 'Libunga na kotinda Niveau 2.', 'Error submitting Level 2.', 'Hitilafu ya kutuma Kiwango cha 2.')
        );
      } finally {
        setL2Saving(false);
      }
    });
  };

  const handleReadFile = (file: File, cb: (dataUrl: string, name: string) => void) => {
    const safeCheck = validateSafeUploadFileName(file.name, ['jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'bmp', 'mp4', 'mov', 'webm']);
    if (!safeCheck.valid) {
      setAdError(safeCheck.reason || 'Format de fichier interdit pour sécurité.');
      return;
    }
    if (file.type.startsWith('image/')) {
      if (file.size > MAX_PHOTO_BYTES) {
        setAdError(
          tx(
            lang,
            `Photo trop lourde (max 50 Mo). ${MEDIA_UPLOAD_LIMIT_BANNER}`,
            `Fɔtɔ eleki kilo (max 50 Mo). ${MEDIA_UPLOAD_LIMIT_BANNER}`,
            `Photo too large (max 50 MB). ${MEDIA_UPLOAD_LIMIT_BANNER}`,
            `Picha ni kubwa sana (kiwango cha juu MB 50).`
          )
        );
        return;
      }
      if (file.size > 4_000_000) {
        setAdMediaUploading(true);
        setAdMediaProgress(5);
        setAdMediaStatus(`Envoi photo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`);
        void uploadUserMediaToStorage(file, {
          onProgress: (pct) => setAdMediaProgress(Math.max(5, Math.min(100, Math.round(pct)))),
          onStatusNotice: (msg) => setAdMediaStatus(msg),
        })
          .then((url) => {
            setAdMediaProgress(100);
            cb(url, file.name);
          })
          .catch((err) => {
            setAdError(err instanceof Error ? err.message : 'Impossible de charger cette image.');
          })
          .finally(() => setAdMediaUploading(false));
        return;
      }
      void compressImageFile(file, 1024, 0.78)
        .then((compressed) => cb(compressed, file.name))
        .catch(() =>
          setAdError(tx(lang, 'Impossible de traiter cette image.', 'Ekoki kosala na elilingi oyo te.', 'Unable to process this image.', 'Imeshindikana kuchakata picha hii.'))
        );
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setAdError(tx(lang, `Fichier trop volumineux (${MEDIA_UPLOAD_LIMIT_BANNER}).`, `Fichier eleki monene (${MEDIA_UPLOAD_LIMIT_BANNER}).`, `File too large (${MEDIA_UPLOAD_LIMIT_BANNER}).`, `Faili ni kubwa sana (${MEDIA_UPLOAD_LIMIT_BANNER}).`));
      return;
    }
    setAdMediaUploading(true);
    setAdMediaProgress(2);
    setAdMediaStatus(`Préparation & compression auto (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`);
    void uploadUserMediaToStorage(file, {
      onProgress: (pct) => setAdMediaProgress(Math.max(2, Math.min(100, Math.round(pct)))),
      onStatusNotice: (msg) => setAdMediaStatus(msg),
    })
      .then((url) => {
        setAdMediaProgress(100);
        cb(url, file.name);
      })
      .catch((err) => {
        setAdError(err instanceof Error ? err.message : "Échec de l'envoi vidéo.");
      })
      .finally(() => setAdMediaUploading(false));
  };

  const handleUploadAdMedia = async (file: File, kind: 'PHOTO' | 'VIDEO') => {
    setAdError(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setAdError(check.error);
        return;
      }
    } else {
      const dur = await new Promise<number>((resolve) => {
        const url = URL.createObjectURL(file);
        const v = document.createElement('video');
        v.preload = 'metadata';
        const done = (d: number) => {
          try { URL.revokeObjectURL(url); } catch {}
          resolve(Number.isFinite(d) ? d : 0);
        };
        const tId = window.setTimeout(() => done(0), 5000);
        v.onloadedmetadata = () => { window.clearTimeout(tId); done(v.duration || 0); };
        v.onerror = () => { window.clearTimeout(tId); done(0); };
        v.src = url;
      });
      const check = validateVideoFile(file, dur > 0 ? dur : undefined);
      if (!check.ok) {
        setAdError(check.error);
        return;
      }
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setAdError('Vidéo trop longue (max 5 minutes / 500 Mo).');
        return;
      }
    }

    setAdMediaUploading(true);
    setAdMediaProgress(2);
    setAdMediaStatus(
      kind === 'VIDEO'
        ? `Compression auto & envoi vidéo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`
        : `Envoi photo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`
    );
    try {
      const url = await uploadUserMediaToStorage(file, {
        onProgress: (pct) => setAdMediaProgress(Math.max(2, Math.min(100, Math.round(pct)))),
        onStatusNotice: (msg) => setAdMediaStatus(msg),
      });
      setAdMediaProgress(100);
      if (kind === 'VIDEO') {
        setAdVideoUrl(url);
        setAdVideoName(file.name);
      } else {
        setAdPhotoDataUrl(url);
        setAdPhotoName(file.name);
      }
    } catch (err) {
      setAdError(err instanceof Error ? err.message : "Échec de l'envoi du média.");
    } finally {
      setAdMediaUploading(false);
    }
  };

  const handleSubmitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdError(null);
    setAdSuccess(null);
    const nextErrs: Record<string, string> = {};
    let firstId = '';
    const threat = detectMaliciousPayload(`${adTitle} ${adDesc} ${adTxRef} ${adLien}`);
    if (threat.malicious) {
      setAdError('Contenu suspect bloqué pour raisons de sécurité.');
      return;
    }
    if (adLien.trim()) {
      const linkCheck = detectPhishingOrScamUrl(adLien.trim());
      if (linkCheck.suspicious) {
        setAdError(linkCheck.reason || 'Lien suspect bloqué.');
        return;
      }
    }
    if (!adTitle.trim() || adTitle.trim().length < 2) {
      nextErrs.adTitle = tx(lang, 'Veuillez saisir le titre de votre publicité.', 'Koma titre ya publicité na yo.', 'Please enter your ad title.', 'Tafadhali weka kichwa cha tangazo lako.');
      if (!firstId) firstId = 'prov-ad-title';
    }
    if (!adDesc.trim() || adDesc.trim().length < 4) {
      nextErrs.adDesc = tx(lang, 'Veuillez décrire brièvement votre offre.', 'Limbola mokuse mosala na yo.', 'Please briefly describe your offer.', 'Tafadhali eleza ofa yako kwa ufupi.');
      if (!firstId) firstId = 'prov-ad-desc';
    }
    if (adTxRef.trim().length < 3) {
      nextErrs.adTxRef = tx(
        lang,
        'Veuillez entrer la référence de transaction Mobile Money (min. 3 caractères).',
        'Koma référence ya Mobile Money (ata makomi 3).',
        'Please enter the Mobile Money transaction reference (min. 3 chars).',
        'Tafadhali weka rejea ya muamala wa Mobile Money (angalau herufi 3).'
      );
      if (!firstId) firstId = 'prov-ad-txref';
    }
    if (firstId) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrs }));
      setAdError(Object.values(nextErrs)[0]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, adTitle: '', adDesc: '', adTxRef: '' }));
    const resolvedTarget = resolveProvinceAndCountryFromCity(
      adSecretCity || adSecretProvince,
      adSecretProvince,
      adSecretCountry
    );
    await runLocked('prov-ad-submit', async () => {
      setAdSubmitting(true);
      try {
        const res = await api.submitAdRequest({
          title: sanitizeUserInput(adTitle, 120),
          description: sanitizeUserInput(adDesc, 260),
          lien: adLien.trim() || undefined,
          durationDays: adDuration,
          zone_secrete: adZoneCategory,
          province_secrete: adZoneCategory === 'PROVINCE' ? resolvedTarget.province : '',
          pays_secret: adZoneCategory === 'INTERNATIONAL' ? '' : resolvedTarget.pays,
          ville_secrete: adZoneCategory === 'PROVINCE' ? resolvedTarget.ville : '',
          amountCdf: selectedAdZonePriceCdf,
          currency: 'CDF',
          operator: adOperator,
          transactionRef: sanitizeUserInput(adTxRef, 80),
          photoDataUrl: adPhotoDataUrl,
          videoUrl: adVideoUrl,
          mediaType: adVideoUrl ? 'VIDEO' : 'PHOTO',
          mediaUrl: adVideoUrl || adPhotoDataUrl,
          proofImageName: adProofName,
          proofDataUrl: adProofDataUrl,
        });
        await publishBillboardAdOnline(res.ad, { requireGoogleAuth: false });
        setAds((prev) => [res.ad, ...prev]);
        setAdSuccess(
          `Campagne enregistrée (EN ATTENTE de validation Admin) · ${formatSingleCurrency(selectedAdZonePriceCdf || 0, 'CDF')} · ${tx(lang, 'Enregistré dans Firestore', 'Ebombami na Firestore', 'Saved in Firestore', 'Imehifadhiwa kwenye Firestore')} - ${formatHeureCongo()}`
        );
        setAdTitle('');
        setAdDesc('');
        setAdLien('');
        setAdTxRef('');
        setAdPhotoDataUrl(undefined);
        setAdPhotoName('');
        setAdVideoUrl(undefined);
        setAdVideoName('');
        setAdMediaProgress(0);
        setAdMediaStatus('');
        setAdProofDataUrl(undefined);
        setAdProofName('');
        onDataChanged();
      } catch (err) {
        setAdError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Envoi de la publicité temporairement indisponible.', 'Kotinda publicité ezali te sikoyo.', 'Ad submission temporarily unavailable.', 'Uwasilishaji wa tangazo haupatikani kwa sasa.')
        );
      } finally {
        setAdSubmitting(false);
      }
    });
  };

  const effectiveSub = resolveEffectiveSubscription(currentUser, provider);
  const isActive = effectiveSub.isActive;
  const canSellInMarket = provider.accountCategory === 'VENDEUR' || provider.accountCategory === 'ENTREPRISE';
  const isStrictVerified = isExpertVerifiedStrict(provider, currentUser);
  const isAvailableNow = provider.availability === 'Disponible' || Boolean(provider.dispoNow);
  const uniqueClientsCount = new Set(
    quotes.map((q) => (q.clientPhone || q.clientName || q.id).trim().toLowerCase())
  ).size;
  const daysRemaining =
    isActive && effectiveSub.endAt
      ? Math.max(0, Math.ceil((Date.parse(effectiveSub.endAt) - Date.now()) / 86400000))
      : 0;
  const communeOptions = DRC_PROVINCE_CITIES[locProvince] || DRC_PROVINCE_CITIES.Kinshasa;
  const dateLocale = lang === 'en' ? 'en-GB' : 'fr-FR';

  return (
    <div className="max-w-6xl mx-auto px-4 lg:px-8 py-6 pb-24 lg:pb-8 space-y-6">
      {(weakConnFallback || refreshing) && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold flex flex-wrap items-center justify-between gap-3 ${
            weakConnFallback
              ? 'bg-amber-50 border-amber-400 text-amber-950'
              : 'bg-sky-50 border-sky-200 text-[#071A3E]'
          }`}
        >
          <span className="flex items-center gap-2 min-w-0">
            <AlertTriangle className={`w-4 h-4 shrink-0 ${weakConnFallback ? 'text-amber-600' : 'text-sky-600'}`} />
            <span>
              {weakConnFallback
                ? tx(
                    lang,
                    'Connexion faible, données affichées depuis la mémoire',
                    'Réseau elɛmbi, makambo oyo ezali na mémoire',
                    'Weak connection, showing cached data'
                  )
                : tx(
                    lang,
                    'Mise à jour en arrière-plan...',
                    'Ezali kobongisa na sima...',
                    'Refreshing in background...'
                  )}
              {lastSyncedAt && weakConnFallback && (
                <span className="font-normal text-amber-800 ml-1">
                  ({new Date(lastSyncedAt).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })})
                </span>
              )}
            </span>
          </span>
          <button
            type="button"
            onClick={loadDashboard}
            className="px-3.5 py-1.5 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black hover:bg-[#0A2A5E] shrink-0 cursor-pointer"
          >
            {tx(lang, 'Réessayer', 'Meka lisusu', 'Retry')}
          </button>
        </div>
      )}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#00C2A8] flex flex-wrap items-center gap-2">
            <span>{tx(lang, 'Espace NAYOPRO', 'Esika NAYOPRO', 'NAYOPRO Space', 'Nafasi ya NAYOPRO')} · {provider.accountCategory}</span>
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-extrabold ${
                isStrictVerified
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {isStrictVerified ? (
                <>
                  <BadgeCheck className="w-3.5 h-3.5" />
                  {t.verifiedBadgeLabel}
                </>
              ) : (
                tx(lang, 'À VÉRIFIER (Photo + ID + WhatsApp)', 'YA KOTALA (Fɔtɔ + ID + WhatsApp)', 'PENDING REVIEW (Photo + ID + WhatsApp)', 'INASUBIRI UTHIBITISHO (Picha + ID + WhatsApp)')
              )}
            </span>
          </p>
          <h1 className="font-display font-extrabold text-2xl text-[#071A3E] dark:text-white mt-0.5">
            {t.proGreeting}, {provider.name}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            {provider.profession} · {provider.province || 'Kinshasa'} ({provider.commune})
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onOpenSos && (
            <button
              type="button"
              onClick={onOpenSos}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold min-h-[42px] shadow-sm"
            >
              <AlertTriangle className="w-4 h-4" />
              {tx(lang, 'SOS URGENCE', 'SOS YA NOKI', 'EMERGENCY SOS', 'DHARURA SOS')}
            </button>
          )}

          {isActive && (
            <button
              type="button"
              onClick={() => onViewPublicProfile(provider)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold min-h-[42px]"
            >
              <Eye className="w-4 h-4 text-[#00C2A8]" />
              {tx(lang, 'Profil public', 'Profil ya bato nyonso', 'Public Profile', 'Wasifu wa umma')}
            </button>
          )}

          {onOpenConversations && (
            <button
              type="button"
              onClick={onOpenConversations}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold min-h-[42px]"
            >
              <MessageSquareText className="w-4 h-4" />
              {tx(lang, 'Messages', 'Mikanda', 'Messages', 'Ujumbe')}
            </button>
          )}

          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[42px]"
          >
            <LogOut className="w-4 h-4" />
            {tx(lang, 'Déconnexion', 'Kobima', 'Log out', 'Toka')}
          </button>
        </div>
      </div>

      {broadcasts.length > 0 && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-extrabold text-[#071A3E] dark:text-[#FFC107] flex items-center gap-1.5 uppercase tracking-wide">
              <Megaphone className="w-4 h-4 text-amber-600 dark:text-[#FFC107] shrink-0" />
              {tx(lang, 'Annonces Officielles NAYOPRO', 'Maloba ya NAYOPRO', 'Official NAYOPRO Announcements', 'Matangazo Rasmi ya NAYOPRO')}
            </p>
            {onOpenConversations && (
              <button
                type="button"
                onClick={onOpenConversations}
                className="text-[11px] font-extrabold text-[#0A2A5E] dark:text-[#00C2A8] hover:underline"
              >
                {tx(lang, 'Messages', 'Mikanda', 'Messages', 'Ujumbe')}
              </button>
            )}
          </div>
          <div className="space-y-2">
            {broadcasts.slice(0, 4).map((b) => (
              <div
                key={b.id}
                className="rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 px-3 py-2 text-xs space-y-0.5"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <span className="font-bold text-[#071A3E] dark:text-white">{b.sender || tx(lang, 'Direction NAYOPRO', 'Bokambi NAYOPRO', 'NAYOPRO Management', 'Usimamizi wa NAYOPRO')}</span>
                  <span className="font-mono-num">
                    {b.createdAt ? new Date(b.createdAt).toLocaleDateString(dateLocale) : ''}
                  </span>
                </div>
                <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">{b.message}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3 CARTES CLAIRES : DEMANDES / CLIENTS / GAINS + BOUTON ON/OFF */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">{t.proMetricRequests}</p>
          <p className="font-mono-num font-extrabold text-2xl text-[#071A3E] dark:text-white mt-1">
            {quotes.length || provider.requestsCount}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">{t.proMetricClients}</p>
          <p className="font-mono-num font-extrabold text-2xl text-[#071A3E] dark:text-white mt-1">
            {uniqueClientsCount}
          </p>
        </div>
        <div id="portefeuille" className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 scroll-mt-24">
          <p className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">{t.proMetricEarnings}</p>
          <MultiPrice amountCdf={provider.declaredRevenueCdf} size="md" className="mt-1" />
        </div>
        <button
          type="button"
          disabled={dispoSaving || isLocked('prov-avail-simple')}
          onClick={() => void handleToggleSimpleAvailability()}
          className={`rounded-2xl border-2 p-4 text-left flex flex-col justify-between transition-colors disabled:opacity-60 ${
            isAvailableNow
              ? 'bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700'
              : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-800 dark:text-white hover:border-[#00C2A8]'
          }`}
        >
          <span className="text-[11px] font-black uppercase tracking-wide opacity-90">
            {tx(lang, 'Statut', 'Statut', 'Status', 'Hali')} : {isAvailableNow ? 'ON' : 'OFF'}
          </span>
          <span className="font-display font-extrabold text-sm mt-1">
            <BusyLabel
              busy={dispoSaving || isLocked('prov-avail-simple')}
              label={isAvailableNow ? t.proAvailableToggleOn : t.proAvailableToggleOff}
              loadingText={tx(lang, 'Chargement...', 'Ezali kofungola...', 'Loading...', 'Inapakia...')}
            />
          </span>
        </button>
      </div>

      {/* BOUTON VERT / GRIS : JE SUIS DISPO MAINTENANT */}
      <section
        className={`rounded-3xl border-2 p-5 space-y-4 ${
          provider.dispoNow
            ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-500'
            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
        }`}
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-[#071A3E] dark:text-slate-200">
              {tx(lang, 'Disponibilité Terrain Temps Réel', 'Bozali na Mosala Sikoyo', 'Real-Time Field Availability', 'Upatikanaji wa Shambani Moja kwa Moja')}
            </p>
            <h2 className="font-display font-extrabold text-lg text-[#071A3E] dark:text-white">
              {provider.dispoNow
                ? `${tx(lang, 'DISPO MAINTENANT', 'NAZALI SIKOYO', 'AVAILABLE NOW', 'NAPATIKANA SASA')} · ${provider.currentCommune || provider.commune} (${provider.dispoUntil ? `${tx(lang, "jusqu'à", 'kino', 'until', 'hadi')} ${new Date(provider.dispoUntil).toLocaleTimeString(dateLocale, { hour: '2-digit', minute: '2-digit' })}` : tx(lang, "Aujourd'hui", 'Lelo', 'Today', 'Leo')})`
                : tx(lang, 'JE SUIS DISPO MAINTENANT (Désactivé)', 'NAZALI DISPO SIKOYO (Ekangami)', 'I AM AVAILABLE NOW (Off)', 'NAPATIKANA SASA (Imezimwa)')}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              {tx(
                lang,
                'Activez ce bouton pour passer en point Vert prioritaire sur la carte et recevoir les demandes urgentes proches.',
                'Fina bouton oyo pona kokoma na point Vert ya liboso na carte mpe kozwa misala ya noki pene.',
                'Turn this on to appear as a priority Green pin on the map and receive nearby urgent requests.',
                'Washa kitufe hiki kuonekana kwa Kijani kwenye ramani na kupokea maombi ya dharura karibu nawe.'
              )}
            </p>
          </div>

          <button
            type="button"
            disabled={dispoSaving || isLocked('prov-dispo')}
            onClick={() => void handleToggleDispo(!provider.dispoNow)}
            className={`px-6 py-3.5 rounded-2xl font-display font-extrabold text-sm transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 ${
              provider.dispoNow
                ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-emerald-600 hover:text-white'
            }`}
          >
            <BusyLabel
              busy={dispoSaving || isLocked('prov-dispo')}
              label={
                provider.dispoNow
                  ? tx(lang, 'JE SUIS DISPO MAINTENANT ✓ (Désactiver)', 'NAZALI DISPO SIKOYO ✓ (Kanga)', 'I AM AVAILABLE NOW ✓ (Turn off)', 'NAPATIKANA SASA ✓ (Zima)')
                  : tx(lang, 'ACTIVER : JE SUIS DISPO MAINTENANT', 'FUNGOLA : NAZALI DISPO SIKOYO', 'TURN ON: I AM AVAILABLE NOW', 'WASHA: NAPATIKANA SASA')
              }
              loadingText={tx(lang, 'Mise à jour...', 'Ezali kobongisa...', 'Updating...', 'Inasasisha...')}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {tx(lang, 'Commune actuelle', 'Commune ya sikoyo', 'Current commune', 'Kata ya sasa')}
            </label>
            <select
              value={dispoCommune}
              onChange={(e) => setDispoCommune(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3"
            >
              {communeOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {tx(lang, 'Métier affiché', 'Mosala oyo ezali komonana', 'Displayed trade', 'Kazi inayoonekana')}
            </label>
            <input
              type="text"
              value={dispoProfession}
              onChange={(e) => setDispoProfession(e.target.value)}
              className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              {tx(lang, 'Durée disponible', 'Ngonga ya kozala dispo', 'Available duration', 'Muda wa upatikanaji')}
            </label>
            <select
              value={dispoDuration}
              onChange={(e) => setDispoDuration(e.target.value as '1h' | '3h' | "Aujourd'hui")}
              className="w-full h-10 rounded-xl border border-slate-300 bg-white px-3"
            >
              <option value="1h">{tx(lang, 'Pendant 1h', 'Pona ngonga 1', 'For 1 hour', 'Kwa saa 1')}</option>
              <option value="3h">{tx(lang, 'Pendant 3h', 'Pona bangonga 3', 'For 3 hours', 'Kwa saa 3')}</option>
              <option value="Aujourd'hui">{tx(lang, 'Aujourd’hui', 'Lelo mobimba', 'Today', 'Leo')}</option>
            </select>
          </div>
          <label className="flex items-center gap-2 pt-5 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={dispoCanTravel}
              onChange={(e) => setDispoCanTravel(e.target.checked)}
              className="accent-emerald-600 w-4 h-4"
            />
            {tx(lang, 'Je peux me déplacer', 'Nakoki kotambola', 'I can travel', 'Naweza kusafiri')}
          </label>
        </div>

        {canSellInMarket && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-200/70 text-xs">
            <input
              type="text"
              value={dispoStockCommune}
              onChange={(e) => setDispoStockCommune(e.target.value)}
              placeholder={tx(lang, 'Commune du dépôt stock', 'Commune ya dépôt ya stock', 'Warehouse commune', 'Kata ya ghala')}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3"
            />
            <input
              type="text"
              value={dispoStockQty}
              onChange={(e) => setDispoStockQty(e.target.value)}
              placeholder={tx(lang, 'Quantité / Tonnage dispo (ex. 35 Tonnes)', 'Motango / Tonne ezali (ndakisa 35 Tonnes)', 'Available quantity / tonnage (e.g. 35 Tons)', 'Kiasi / Tani zilizopo (mf. Tani 35)')}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3"
            />
            <label className="flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
              <input
                type="checkbox"
                checked={dispoDeliverToday}
                onChange={(e) => setDispoDeliverToday(e.target.checked)}
                className="accent-[#00C2A8] w-4 h-4"
              />
              <Truck className="w-4 h-4 text-[#00C2A8]" />
              {tx(lang, 'Je peux livrer aujourd’hui', 'Nakoki komema lelo', 'I can deliver today', 'Naweza kuleta leo')}
            </label>
          </div>
        )}

        {dispoFeedback && (
          <p className="text-xs font-bold text-emerald-800">{dispoFeedback}</p>
        )}
      </section>

      {/* DEMANDES URGENTES PROCHES (OUI / NON) */}
      {urgentDemands.length > 0 && (
        <section className="bg-amber-50 rounded-2xl border border-amber-300 p-5 space-y-3">
          <h2 className="font-display font-extrabold text-base text-[#071A3E]">
            {tx(lang, 'Demandes Urgentes à Proximité', 'Misala ya Noki Pene na Yo', 'Nearby Urgent Requests', 'Maombi ya Dharura Karibu')} ({urgentDemands.length})
          </h2>
          <div className="space-y-2.5">
            {urgentDemands.map((d) => {
              const acceptedByMe = d.acceptedByProviderId === provider.id;
              return (
                <div
                  key={d.id}
                  className="bg-white rounded-xl border border-amber-200 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-bold text-[#071A3E]">{d.service || d.query}</p>
                    <p className="text-slate-500">
                      {d.province} · {d.commune} · {tx(lang, 'Client', 'Mokiliya', 'Client', 'Mteja')} : {d.userName || tx(lang, 'Client NAYOPRO', 'Mokiliya NAYOPRO', 'NAYOPRO Client', 'Mteja NAYOPRO')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {acceptedByMe || d.status !== 'En attente' ? (
                      <span className="px-3 py-1.5 rounded-lg bg-slate-100 font-bold text-[#071A3E]">
                        {acceptedByMe ? tx(lang, 'Accepté par vous ✓', 'Ondimi yango ✓', 'Accepted by you ✓', 'Umekubali ✓') : d.status}
                      </span>
                    ) : (
                      <>
                        <button
                          type="button"
                          disabled={isLocked(`prov-demand-${d.id}`)}
                          onClick={() => void handleRespondUrgentDemand(d.id, 'OUI')}
                          className="px-3.5 py-2 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-60"
                        >
                          <BusyLabel
                            busy={isLocked(`prov-demand-${d.id}`)}
                            label={tx(lang, 'OUI, DISPO', 'IYO, NAZALI', 'YES, AVAILABLE', 'NDIYO, NAPATIKANA')}
                            loadingText={tx(lang, 'Envoi...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')}
                          />
                        </button>
                        <button
                          type="button"
                          disabled={isLocked(`prov-demand-${d.id}`)}
                          onClick={() => void handleRespondUrgentDemand(d.id, 'NON')}
                          className="px-3.5 py-2 rounded-lg bg-slate-200 text-slate-700 font-bold disabled:opacity-60"
                        >
                          {tx(lang, 'NON', 'TE', 'NO', 'HAPANA')}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* CARTE CODE MATRICULE */}
      <MatriculeCard
        matricule={
          provider.matricule ||
          currentUser.matricule ||
          (provider.accountCategory === 'ENTREPRISE'
            ? 'NAYO-EN-0001'
            : provider.accountCategory === 'VENDEUR'
              ? 'NAYO-VD-0001'
              : 'NAYO-EX-0001')
        }
        roleLabel={
          provider.accountCategory === 'ENTREPRISE'
            ? tx(lang, 'Entreprise', 'Entreprise', 'Company', 'Kampuni')
            : provider.accountCategory === 'VENDEUR'
              ? tx(lang, 'Vendeur', 'Moteki', 'Seller', 'Muuzaji')
              : tx(lang, 'Expert', 'Expert', 'Expert', 'Mtaalamu')
        }
        status={effectiveSub.status}
        userName={provider.name}
      />

      {/* Statut Abonnement (Point 13 & 16 verrouillés · Source unique Condition 3) */}
      {(() => {
        const catCode = effectiveSub.category || provider.subscriptionCategory || 'C';
        const catLabel = catCode === 'A' ? 'A = 1S' : catCode === 'B' ? 'B = 15 JRS' : 'C = 1 MOIS';
        const endDateExact = effectiveSub.endAt
          ? formatDateTimeExactCongo(effectiveSub.endAt, lang).full
          : '—';
        const startDateExact = effectiveSub.startAt
          ? formatDateTimeExactCongo(effectiveSub.startAt, lang).full
          : '—';
        const countdown = effectiveSub.endAt
          ? computeRemainingCountdown(effectiveSub.endAt, lang)
          : { expired: false, days: 0, hours: 0, minutes: 0, totalHours: 0, text: '—' };
        const hasPendingPayment = !isActive && payments.some((p) => p.status === 'En attente');
        const isExpiredOrInactive =
          effectiveSub.status === 'EXPIRÉ' ||
          effectiveSub.status === 'INACTIF' ||
          (isActive && Boolean(effectiveSub.endAt) && countdown.expired);
        const isBossFreeActive = isActive && provider.activationSource === 'MANUEL_BOSS';
        const exactStatusTitle = currentUser.suspended
          ? tx(lang, 'Compte Bloqué - Tentative de fraude', 'Compte Ekangami - Momekano ya kobuba', 'Account Blocked - Fraud attempt')
          : isActive && !countdown.expired
            ? isBossFreeActive
              ? tx(
                  lang,
                  'Compte Activé gratuitement par le Boss (non vérifié)',
                  'Compte efungwami ofele na Boss (etalami nanu te)',
                  'Account Activated free by Boss (unverified)'
                )
              : tx(
                  lang,
                  `Abonnement Validé - Catégorie ${catLabel} jusqu'au ${endDateExact} - Compte Actif`,
                  `Abonnement Endimami - Catégorie ${catLabel} kino ${endDateExact} - Compte Ezali Kopela`,
                  `Subscription Validated - Category ${catLabel} until ${endDateExact} - Active Account`,
                  `Usajili Umethibitishwa - Kitengo ${catLabel} hadi ${endDateExact} - Akaunti Inafanya Kazi`
                )
            : hasPendingPayment
              ? tx(lang, 'En attente d’activation — Paiement en cours de vérification', 'En attente d’activation — Futa ezali kotalama', 'Pending activation — Payment under review')
              : isExpiredOrInactive
                ? tx(lang, 'En attente d’activation — Abonnement expiré', 'En attente d’activation — Abonnement esili', 'Pending activation — Subscription expired')
                : tx(lang, "En attente d'activation", "Kozela kofungwama (En attente d'activation)", 'Pending activation');

        const needsRenewalAlert =
          (isActive && !countdown.expired && countdown.days <= 2 && !isBossFreeActive) || isExpiredOrInactive;

        return (
          <div
            className={`rounded-2xl border p-5 space-y-3 ${
              currentUser.suspended
                ? 'bg-red-600 text-white border-red-700'
                : isActive && !countdown.expired
                  ? 'bg-[#00C2A8]/10 border-[#00C2A8]/40 text-[#071A3E]'
                  : isExpiredOrInactive
                    ? 'bg-red-50 border-red-200 text-red-950'
                    : 'bg-amber-50 border-amber-200 text-amber-950'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 font-display font-black text-sm sm:text-base">
                  {isActive && !countdown.expired ? (
                    <BadgeCheck className="w-5 h-5 text-[#00C2A8] shrink-0" />
                  ) : (
                    <Clock className="w-5 h-5 text-amber-700 shrink-0" />
                  )}
                  <span>{exactStatusTitle}</span>
                </div>
                {isActive && !countdown.expired ? (
                  <div className="space-y-0.5 text-xs">
                    {isBossFreeActive ? (
                      <p className="font-bold text-amber-900">
                        {tx(
                          lang,
                          'Votre compte est actif sur la plateforme grâce au Boss, sans badge vérifié ni panneau publicitaire tant qu’aucun abonnement payé et avis clients réels ne sont réunis (Règle 33).',
                          'Compte na yo ezali kopela na ndingisa ya Boss, kasi ezali na badge vérifié te to panneau te kino okofuta abonnement (Règle 33).',
                          'Your account is active via the Boss, without a verified badge or billboard until a paid subscription and real client reviews are met (Rule 33).',
                          'Akaunti yako iko hai kupitia Boss, bila beji iliyothibitishwa wala bango hadi usajili uliofanyika na maoni halisi ya wateja (Kanuni 33).'
                        )}
                      </p>
                    ) : (
                      <>
                        <p className="font-bold text-emerald-800 dark:text-emerald-300">
                          {tx(
                            lang,
                            `Ton abonnement Catégorie ${catLabel} finit le ${endDateExact} - Il te reste `,
                            `Abonnement na yo Catégorie ${catLabel} ekosila ${endDateExact} - Etikali `,
                            `Your Category ${catLabel} subscription ends on ${endDateExact} - Remaining: `,
                            `Usajili wako wa Kitengo ${catLabel} unaisha ${endDateExact} - Imebaki `
                          )}
                          <strong className="font-mono-num">
                            {tx(
                              lang,
                              `${countdown.days} Jours et ${countdown.hours} Heures`,
                              `Mikolo ${countdown.days} mpe Ngonga ${countdown.hours}`,
                              `${countdown.days} Days and ${countdown.hours} Hours`,
                              `Siku ${countdown.days} na Saa ${countdown.hours}`
                            )}
                          </strong>.
                        </p>
                        {provider.subscriptionStartAt && (
                          <p className="text-[11px] text-slate-600 font-mono-num">
                            {tx(
                              lang,
                              `Début exact : ${startDateExact} · Fin exacte : ${endDateExact}`,
                              `Ebandeli : ${startDateExact} · Suka : ${endDateExact}`,
                              `Exact start: ${startDateExact} · Exact end: ${endDateExact}`,
                              `Mwanzo kamili: ${startDateExact} · Mwisho kamili: ${endDateExact}`
                            )}
                          </p>
                        )}
                      </>
                    )}
                    <p className="text-[11px] text-slate-600">
                      {tx(
                        lang,
                        'Votre profil est VISIBLE et ACTIF pour tous les clients de Kinshasa et de la RDC.',
                        'Profil na yo ezali KOMONANA mpe EZALI KOPELA mpo na bakiliya nyonso ya Kinshasa mpe RDC.',
                        'Your profile is VISIBLE and ACTIVE to all clients in Kinshasa and across the DRC.',
                        'Wasifu wako UNAONEKANA na UPO HAI kwa wateja wote wa Kinshasa na DRC.'
                      )}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed">
                    {tx(
                      lang,
                      "Votre compte est enregistré mais invisible au public (Experts, Marché, Panneau, Veille TV). Payez votre abonnement pour une activation automatique directe, ou attendez une activation manuelle par le Boss.",
                      "Compte na yo ekomami kasi emonani nanu te. Futa abonnement mpo efungwama mbala moko, to zela Boss afungola yango.",
                      'Your account is saved but hidden from the public (Experts, Market, Billboard, TV Standby). Pay your subscription to activate automatically, or wait for manual Boss activation.'
                    )}
                  </p>
                )}
                {(provider.activationRejectedReason || provider.subscriptionRejectionReason) && !isActive && (
                  <p className="text-xs font-bold text-red-700">
                    Motif du refus : {provider.activationRejectedReason || provider.subscriptionRejectionReason}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#071A3E] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <CreditCard className="w-4 h-4 text-[#FFC107]" />
                  {isActive && !countdown.expired && !isBossFreeActive
                    ? tx(lang, 'Abonnement (Actif)', 'Abonnement (Ezali kopela)', 'Subscription (Active)')
                    : tx(lang, 'Payer et activer directement', 'Futa mpe fungola mbala moko', 'Pay & activate directly')}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAdForm(true);
                    setAdSuccess(null);
                  }}
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold whitespace-nowrap hover:bg-[#ffca2c]"
                >
                  <Megaphone className="w-4 h-4" />
                  {tx(lang, 'Publier ma Pub', 'Tia Pub na ngai', 'Post my Ad')}
                </button>
              </div>
            </div>

            {needsRenewalAlert && !currentUser.suspended && (
              <div className="pt-3 border-t border-amber-300/70 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-bold">
                  {countdown.expired || isExpiredOrInactive
                    ? tx(
                        lang,
                        "Rappel Jour J : votre abonnement est expiré. Renouvelez maintenant en CDF pour redevenir visible.",
                        'Likebisi ya lelo : abonnement na yo esili. Futa lisusu na CDF mpo omonana.',
                        'Day-0 Reminder: your subscription has expired. Renew now in CDF to stay visible.'
                      )
                    : tx(
                        lang,
                        `Rappel J-${countdown.days} : il reste ${countdown.days} Jours et ${countdown.hours} Heures avant expiration.`,
                        `Likebisi J-${countdown.days} : etikali mikolo ${countdown.days} mpe ngonga ${countdown.hours}.`,
                        `J-${countdown.days} Reminder: ${countdown.days} Days and ${countdown.hours} Hours remaining before expiry.`
                      )}
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={onOpenSubscription}
                    className="px-3.5 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                  >
                    {tx(lang, 'Renouveler maintenant', 'Bongisa lisusu sikoyo', 'Renew now')}
                  </button>
                  <a
                    href={buildWhatsAppLink(
                      `Bonjour Admin NAYOPRO, je souhaite renouveler mon abonnement ${catLabel} pour ${provider.name} (Matricule : ${provider.matricule || '-'}).`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                  >
                    <MessageCircle className="w-4 h-4 text-[#00C2A8]" />
                    WhatsApp Admin
                  </a>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* WALLET NAYO PRO + DETTE 20% + RÉCLAMATIONS */}
      <NayoWalletDebtModule currentUser={currentUser} />
      <NayoProtectionClaimsModule currentUser={currentUser} />

      {/* NIVEAU 2 VÉRIFICATION EXPERT / VENDEUR */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold text-[#071A3E] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#00C2A8]" />
              {tx(lang, 'Badge Confiance Niveau 2', 'Badge ya Kondimama Niveau 2', 'Trust Badge Level 2', 'Beji ya Uaminifu Kiwango cha 2')} :{' '}
              {provider.verificationTier === 'VERIFIE' || provider.verified
                ? tx(lang, 'EXPERT VÉRIFIÉ ✓', 'EXPERT ENDIMAMI ✓', 'VERIFIED EXPERT ✓', 'MTAALAMU ALIYETHIBITISHWA ✓')
                : provider.verificationTier === 'SOUMIS'
                  ? tx(lang, 'Dossier soumis au Fondateur', 'Dossier etindami epai ya Mokeli', 'File submitted to Founder', 'Jalada limetumwa kwa Mwanzilishi')
                  : tx(lang, 'NOUVEAU - À VÉRIFIER', 'YA SIKA - YA KOTALA', 'NEW - TO VERIFY', 'MPYA - KUHAKIKIWA')}
            </p>
            <p className="text-xs text-slate-600 mt-0.5">
              {tx(
                lang,
                "Ajoutez 1 photo de réalisation + votre pièce d'identité (ou courte vidéo métier) pour obtenir le badge vérifié.",
                'Bakisa fɔtɔ 1 ya mosala + mokanda ya bomoto (to vidéo mokuse ya mosala) pona kozwa badge endimami.',
                'Add 1 work photo + your ID document (or short trade video) to earn the verified badge.',
                'Ongeza picha 1 ya kazi + kitambulisho chako (au video fupi ya kazi) kupata beji iliyothibitishwa.'
              )}
            </p>
          </div>
          {provider.verificationTier !== 'VERIFIE' && (
            <button
              type="button"
              onClick={() => setShowL2Form((v) => !v)}
              className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              {showL2Form
                ? tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')
                : tx(lang, 'Compléter Niveau 2', 'Kokisa Niveau 2', 'Complete Level 2', 'Kamilisha Kiwango cha 2')}
            </button>
          )}
        </div>

        {l2Feedback && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
            {l2Feedback}
          </div>
        )}

        {showL2Form && (
          <form noValidate onSubmit={handleSubmitLevel2} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Photos de réalisations / Avant-Après', 'Bafɔtɔ ya misala / Liboso-Sima', 'Work photos / Before-After', 'Picha za kazi / Kabla-Baada')}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleReadFile(f, (url) => setL2WorkPhotos((prev) => [...prev.slice(-4), url]));
                  }}
                  className="w-full"
                />
                {l2WorkPhotos.length > 0 && (
                  <p className="text-[#00C2A8] font-bold mt-1">
                    {l2WorkPhotos.length} {tx(lang, 'photo(s) prête(s)', 'fɔtɔ ebongi', 'photo(s) ready', 'picha tayari')}
                  </p>
                )}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Carte Électeur / Passeport / Permis', 'Carte Électeur / Passeport / Permis', 'Voter Card / Passport / License', 'Kadi ya Mpiga Kura / Pasipoti / Leseni')}
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleReadFile(f, (url) => setL2IdDoc(url));
                  }}
                  className="w-full"
                />
                {l2IdDoc && <p className="text-[#00C2A8] font-bold mt-1">{tx(lang, 'Pièce ajoutée ✓', 'Mokanda ebakisami ✓', 'ID added ✓', 'Kitambulisho kimeongezwa ✓')}</p>}
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Ou courte vidéo 10s métier (optionnel)', 'To vidéo mokuse 10s ya mosala (soki olingi)', 'Or short 10s trade video (optional)', 'Au video fupi ya sekunde 10 (hiari)')}
                </label>
                <input
                  type="file"
                  accept="video/*"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleReadFile(f, (url) => setL2Video(url));
                  }}
                  className="w-full"
                />
              </div>

              {REGULATED_METIER_KEYWORDS.some((kw) => (provider.profession || '').toLowerCase().includes(kw)) && (
                <div>
                  <label className="block font-bold text-amber-800 mb-1">
                    {tx(lang, 'Certificat / Diplôme / Ordre Professionnel *', 'Certificat / Diplôme / Ordre Professionnel *', 'Certificate / Diploma / License *', 'Cheti / Stashahada / Leseni ya Kitaaluma *')}
                  </label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleReadFile(f, (url) => setL2RegCert(url));
                    }}
                    className="w-full"
                  />
                </div>
              )}

              {VEHICLE_METIER_KEYWORDS.some((kw) => (provider.profession || '').toLowerCase().includes(kw)) && (
                <div>
                  <label className="block font-bold text-amber-800 mb-1">
                    {tx(lang, 'Permis + Carte Rose + Assurance Véhicule *', 'Permis + Carte Rose + Assurance ya Motuka *', 'License + Registration + Vehicle Insurance *', 'Leseni + Kadi ya Gari + Bima *')}
                  </label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleReadFile(f, (url) => setL2VehicleDoc(url));
                    }}
                    className="w-full"
                  />
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={l2Saving || isLocked('prov-l2-submit')}
              className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-60"
            >
              <BusyLabel
                busy={l2Saving || isLocked('prov-l2-submit')}
                label={tx(lang, 'Envoyer mon dossier Niveau 2 au Fondateur', 'Tinda dossier Niveau 2 epai ya Mokeli', 'Send Level 2 file to Founder', 'Tuma jalada la Kiwango cha 2 kwa Mwanzilishi')}
                loadingText={tx(lang, 'Envoi...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')}
              />
            </button>
          </form>
        )}
      </section>

      {/* Localisation & GPS */}
      <form
        noValidate
        onSubmit={handleSaveLocation}
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="space-y-1">
            <p className="text-xs font-extrabold text-[#071A3E] flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#00C2A8]" />
              {tx(lang, 'Ma Localisation GPS & Quartier (Toute la RDC)', 'Esika na ngai ya GPS & Quartier (RDC mobimba)', 'My GPS Location & Neighborhood (All DRC)', 'Eneo langu la GPS & Mtaa (DRC Yote)')}
            </p>
            <p className="text-[11px] text-slate-500">
              {tx(lang, 'Seul le quartier est affiché aux clients pour votre sécurité.', 'Kaka quartier nde ekomonana epai ya bakiliya pona libateli na yo.', 'Only your neighborhood is shown to clients for your safety.', 'Mtaa wako pekee ndio unaoonyeshwa kwa wateja kwa usalama wako.')}{' '}
              {typeof provider.gpsLat === 'number'
                ? tx(lang, 'GPS enregistré ✓', 'GPS ebombami ✓', 'GPS saved ✓', 'GPS imehifadhiwa ✓')
                : tx(lang, 'GPS non encore partagé.', 'GPS ekabolami nanu te.', 'GPS not shared yet.', 'GPS bado haijashirikiwa.')}
            </p>
            {locGpsMsg && <p className="text-[11px] font-bold text-[#00C2A8]">{locGpsMsg}</p>}
          </div>

          <button
            type="button"
            disabled={isLocked('prov-gps')}
            onClick={handleShareGpsDashboard}
            className="h-10 px-4 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-60"
          >
            <BusyLabel
              busy={isLocked('prov-gps')}
              label={tx(lang, 'Partager ma position GPS', 'Kabola esika na ngai ya GPS', 'Share my GPS location', 'Shiriki eneo langu la GPS')}
              loadingText={tx(lang, 'GPS en cours...', 'GPS ezali kokamata...', 'Capturing GPS...', 'Inakamata GPS...')}
              icon={<Navigation className="w-3.5 h-3.5" />}
            />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 items-end">
          <div className="lg:col-span-2">
            <DrcLocationFields
              province={locProvince}
              commune={locCommune}
              onChangeProvince={setLocProvince}
              onChangeCommune={setLocCommune}
              compact
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {tx(lang, 'Quartier', 'Quartier', 'Neighborhood', 'Mtaa')}
            </label>
            <input
              type="text"
              value={locQuartier}
              onChange={(e) => setLocQuartier(e.target.value)}
              placeholder={tx(lang, 'Ex. Himbi, Makelele...', 'Ndakisa Himbi, Makelele...', 'E.g. Himbi, Makelele...', 'Mf. Himbi, Makelele...')}
              className="w-full h-10 rounded-xl border border-slate-300 px-3 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              {tx(lang, 'Téléphone / Mobile Money', 'Téléphone / Mobile Money', 'Phone / Mobile Money', 'Simu / Mobile Money')}
            </label>
            <input
              type="tel"
              value={locPhone}
              onChange={(e) => setLocPhone(e.target.value)}
              placeholder="+243 81 000 0000"
              className="w-full h-10 rounded-xl border border-slate-300 px-3 text-xs font-mono-num font-bold"
            />
          </div>
          <button
            type="submit"
            disabled={isLocked('prov-save-loc')}
            className="h-10 px-4 rounded-xl border border-[#071A3E] text-[#071A3E] text-xs font-bold hover:bg-slate-50 disabled:opacity-60"
          >
            <BusyLabel
              busy={isLocked('prov-save-loc')}
              label={tx(lang, 'Enregistrer Coordonnées', 'Bomba', 'Save Details', 'Hifadhi')}
              loadingText={tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...')}
            />
          </button>
        </div>
        {!locPhone.trim() && (
          <p className="text-[11px] font-semibold text-amber-700">
            Aucun numéro de téléphone enregistré sur ce profil. Ajoutez votre numéro Mobile Money ci-dessus.
          </p>
        )}
      </form>

      {/* PUBLICITÉ PANNEAU PREMIUM (1 / 7 / 30 JOURS) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-[#071A3E] flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#FFC107]" />
              {tx(lang, 'Publicité Panneau Premium NAYOPRO', 'Publicité Panneau Premium NAYOPRO', 'NAYOPRO Premium Billboard Ad', 'Tangazo la Bango Kuu NAYOPRO')}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              1 {tx(lang, 'Jour', 'Mokolo', 'Day', 'Siku')} : <strong>{formatTriple(AD_PRICING[1])}</strong> · 7 {tx(lang, 'Jours', 'Mikolo', 'Days', 'Siku')} :{' '}
              <strong>{formatTriple(AD_PRICING[7])}</strong> · 30 {tx(lang, 'Jours', 'Mikolo', 'Days', 'Siku')} :{' '}
              <strong>{formatTriple(AD_PRICING[30])}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAdForm((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {showAdForm
              ? tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')
              : tx(lang, 'Publier ma Pub', 'Tia Pub na ngai', 'Post my Ad', 'Chapisha Tangazo')}
          </button>
        </div>

        {adSuccess && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900">
            {adSuccess}
          </div>
        )}

        {showAdForm && (
          <form noValidate onSubmit={handleSubmitAd} className="p-4 sm:p-5 rounded-2xl bg-[#F5F7FB] border border-slate-200 space-y-4">
            {adError && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-bold">{adError}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tx(lang, 'Titre de la pub *', 'Titre ya pub *', 'Ad title *', 'Kichwa cha tangazo *')}
                </label>
                <input
                  id="prov-ad-title"
                  type="text"
                  required
                  value={adTitle}
                  onChange={(e) => {
                    setAdTitle(e.target.value);
                    if (fieldErrors.adTitle) setFieldErrors((prev) => ({ ...prev, adTitle: '' }));
                  }}
                  placeholder={tx(lang, 'Ex. Promo Plomberie Express -20%', 'Ndakisa Promo Plomberie Express -20%', 'E.g. Express Plumbing Promo -20%', 'Mf. Ofa ya Mabomba -20%')}
                  className={fieldErrorClass(Boolean(fieldErrors.adTitle), 'w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white')}
                />
                <FieldErrorText message={fieldErrors.adTitle} />
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Photo (max 50 Mo)', 'Fɔtɔ (max 50 Mo)', 'Photo (max 50 MB)', 'Picha (juu MB 50)')}
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 bg-white text-xs cursor-pointer hover:border-[#00C2A8]">
                      <span className="truncate text-slate-600">
                        {adPhotoName || tx(lang, 'Choisir une photo', 'Pona fɔtɔ moko', 'Choose a photo', 'Chagua picha')}
                      </span>
                      <Upload className="w-4 h-4 text-[#00C2A8] shrink-0" />
                      <input
                        type="file"
                        accept={PHOTO_ONLY_INPUT_ACCEPT}
                        disabled={adMediaUploading}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadAdMedia(file, 'PHOTO');
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Vidéo (max 500 Mo / 5 min)', 'Video (max 500 Mo / 5 min)', 'Video (max 500 MB / 5 min)', 'Video (MB 500 / dk 5)')}
                    </label>
                    <label className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-amber-400 px-3 py-2 bg-white text-xs cursor-pointer hover:border-[#071A3E]">
                      <span className="truncate text-slate-600">
                        {adVideoName || tx(lang, 'Choisir une vidéo', 'Pona video moko', 'Choose a video', 'Chagua video')}
                      </span>
                      <Video className="w-4 h-4 text-amber-600 shrink-0" />
                      <input
                        type="file"
                        accept={BILLBOARD_FILE_INPUT_ACCEPT}
                        disabled={adMediaUploading}
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadAdMedia(file, file.type.startsWith('image/') ? 'PHOTO' : 'VIDEO');
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>
                {(adMediaUploading || adMediaProgress > 0) && (
                  <div className="p-2.5 rounded-xl bg-white border border-[#00C2A8]/50 space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-[#071A3E]">
                      <span className="truncate">{adMediaStatus || 'Envoi en cours...'}</span>
                      <span className="font-mono-num">{adMediaProgress}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-[#00C2A8] transition-all duration-200"
                        style={{ width: `${Math.min(100, Math.max(0, adMediaProgress))}%` }}
                      />
                    </div>
                  </div>
                )}
                <p className="text-[11px] font-black text-[#071A3E]">
                  {MEDIA_UPLOAD_LIMIT_BANNER}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Description courte *', 'Ndimbola mokuse *', 'Short description *', 'Maelezo mafupi *')}
              </label>
              <textarea
                id="prov-ad-desc"
                rows={2}
                required
                value={adDesc}
                onChange={(e) => {
                  setAdDesc(e.target.value);
                  if (fieldErrors.adDesc) setFieldErrors((prev) => ({ ...prev, adDesc: '' }));
                }}
                className={fieldErrorClass(Boolean(fieldErrors.adDesc), 'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white')}
              />
              <FieldErrorText message={fieldErrors.adDesc} />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Lien web / page de destination (optionnel, https://)
              </label>
              <input
                type="url"
                value={adLien}
                onChange={(e) => setAdLien(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              />
            </div>

            <div className="rounded-xl border border-[#071A3E]/20 bg-white p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-black text-[#071A3E] uppercase">
                  Zone de diffusion — 3 Catégories (CDF uniquement)
                </p>
                <span className="text-[11px] font-bold text-slate-500">
                  Choisissez 1 catégorie · Aucun badge géographique affiché au public
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([
                  {
                    key: 'PROVINCE' as AdZoneCategory,
                    label: 'PAR PROVINCE',
                    sub: 'Ex : Kinshasa, Kongo-Central, Haut-Katanga...',
                    price: adZonePricingState.priceProvinceCdf,
                  },
                  {
                    key: 'PAYS' as AdZoneCategory,
                    label: 'PAR PAYS',
                    sub: 'Ex : RDC, Congo-Brazzaville, Cameroun...',
                    price: adZonePricingState.pricePaysCdf,
                  },
                  {
                    key: 'INTERNATIONAL' as AdZoneCategory,
                    label: 'INTERNATIONAL',
                    sub: 'Tout le monde voit partout',
                    price: adZonePricingState.priceInternationalCdf,
                  },
                ]).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setAdZoneCategory(opt.key)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      adZoneCategory === opt.key
                        ? 'border-[#071A3E] bg-[#071A3E] text-white'
                        : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-[#00C2A8]'
                    }`}
                  >
                    <p className="text-xs font-black flex items-center justify-between gap-1">
                      <span>{opt.label}</span>
                      <span>{adZoneCategory === opt.key ? '☑' : '☐'}</span>
                    </p>
                    <p className={`text-[10px] mt-0.5 ${adZoneCategory === opt.key ? 'text-slate-200' : 'text-slate-500'}`}>
                      {opt.sub}
                    </p>
                    <p className={`text-xs font-extrabold mt-1.5 tabular-nums ${adZoneCategory === opt.key ? 'text-[#FFC107]' : 'text-[#071A3E]'}`}>
                      {formatSingleCurrency(opt.price || 0, 'CDF')}
                    </p>
                  </button>
                ))}
              </div>

              {adZoneCategory === 'PROVINCE' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Province cible *
                    </label>
                    <select
                      value={adSecretProvince}
                      onChange={(e) => {
                        setAdSecretProvince(e.target.value);
                        setAdSecretCountry('RDC');
                      }}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                    >
                      {BILLBOARD_PROVINCE_OPTIONS.map((prov) => (
                        <option key={prov} value={prov}>{prov}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Ville principale (optionnel)
                    </label>
                    <select
                      value={adSecretCity}
                      onChange={(e) => setAdSecretCity(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                    >
                      <option value="">-- Toute la province --</option>
                      {BILLBOARD_TOP_CITY_OPTIONS.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {adZoneCategory === 'PAYS' && (
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Pays cible *
                  </label>
                  <select
                    value={adSecretCountry}
                    onChange={(e) => setAdSecretCountry(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                  >
                    {BILLBOARD_COUNTRY_OPTIONS.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-[11px] text-amber-950 space-y-0.5">
                <p className="font-black">Paiement Mobile Money en CDF uniquement :</p>
                <p>Vodacom M-Pesa : <strong>+243 82 13 38 794 (GADI EZRA)</strong></p>
                <p>Orange Money : <strong>+243 85 35 96 856 (Jérémie D.)</strong></p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Durée Panneau Premium', 'Ngonga ya Panneau Premium', 'Premium Billboard Duration', 'Muda wa Bango Kuu')}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {([1, 7, 30] as const).map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setAdDuration(days)}
                    className={`p-3 rounded-xl border text-left transition-colors ${
                      adDuration === days
                        ? 'border-[#071A3E] bg-[#071A3E] text-white'
                        : 'border-slate-300 bg-white text-slate-800'
                    }`}
                  >
                    <p className="text-xs font-bold">
                      {tx(lang, `Pub ${days} Jour(s)`, `Pub Mikolo ${days}`, `${days}-Day Ad`, `Tangazo Siku ${days}`)}
                    </p>
                    <p className={`text-[11px] font-extrabold mt-1 tabular-nums ${adDuration === days ? 'text-[#FFC107]' : 'text-[#071A3E]'}`}>
                      {formatSingleCurrency(selectedAdZonePriceCdf || 0, 'CDF')}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {getOperatorsForCurrency('CDF').map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => {
                    setAdCurrency('CDF');
                    setAdOperator(op);
                  }}
                  className={`py-2 rounded-xl border text-xs font-bold ${
                    adOperator === op ? 'border-[#00C2A8] bg-[#00C2A8]/20 text-[#071A3E]' : 'bg-white border-slate-300'
                  }`}
                >
                  {op}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <input
                  id="prov-ad-txref"
                  type="text"
                  required
                  value={adTxRef}
                  onChange={(e) => {
                    setAdTxRef(e.target.value);
                    if (fieldErrors.adTxRef) setFieldErrors((prev) => ({ ...prev, adTxRef: '' }));
                  }}
                  placeholder={tx(lang, 'Référence transaction *', 'Référence ya lifuti *', 'Transaction reference *', 'Rejea ya muamala *')}
                  className={fieldErrorClass(Boolean(fieldErrors.adTxRef), 'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num bg-white')}
                />
                <FieldErrorText message={fieldErrors.adTxRef} />
              </div>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 bg-white text-xs cursor-pointer h-[42px]">
                <span className="truncate text-slate-600">
                  {adProofName || tx(lang, 'Capture reçu * (image)', 'Fɔtɔ ya reçu', 'Receipt screenshot', 'Picha ya risiti')}
                </span>
                <Upload className="w-4 h-4 text-[#00C2A8] shrink-0" />
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      handleReadFile(file, (url, n) => {
                        setAdProofDataUrl(url);
                        setAdProofName(n);
                      });
                    }
                  }}
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={adSubmitting || isLocked('prov-ad-submit')}
              className="w-full min-h-[46px] rounded-xl bg-[#071A3E] text-white text-sm font-extrabold disabled:opacity-60"
            >
              <BusyLabel
                busy={adSubmitting || isLocked('prov-ad-submit')}
                label={`${tx(lang, "J'ai payé", 'Nafuti', 'I paid', 'Nimelipa')} ${formatSingleCurrency(selectedAdZonePriceCdf || 0, 'CDF')} (${adOperator}) · Envoyer pour validation Admin`}
                loadingText={tx(lang, 'Envoi en cours...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')}
              />
            </button>
          </form>
        )}

        {ads.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            {ads.map((ad) => (
              <div key={ad.id} className="rounded-xl border border-slate-200 p-3.5 text-xs space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 truncate">{ad.title}</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-[#071A3E]">
                    {ad.status}
                  </span>
                </div>
                <p className="text-slate-500">
                  {tx(lang, `Pub ${ad.durationDays}j`, `Pub ${ad.durationDays}m`, `${ad.durationDays}d Ad`, `Tangazo ${ad.durationDays}s`)} · {formatSingleCurrency(ad.paidAmount ?? ad.amountCdf, ad.currency ?? 'CDF')}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{tx(lang, 'Vues', 'Botali', 'Views', 'Mionekano')}</p>
          <p className="font-mono-num font-extrabold text-2xl text-[#071A3E] mt-1">{provider.viewsCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{tx(lang, 'Devis reçus', 'Badevis ezwami', 'Quotes received', 'Makadirio yaliyopokelewa')}</p>
          <p className="font-mono-num font-extrabold text-2xl text-[#071A3E] mt-1">{provider.requestsCount}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{tx(lang, 'Revenus (0% comm.)', 'Mbongo ezwami (0% comm.)', 'Earnings (0% fee)', 'Mapato (0% kamisheni)')}</p>
          <MultiPrice amountCdf={provider.declaredRevenueCdf} size="md" className="mt-1" />
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500">{tx(lang, 'Note clients', 'Note ya bakiliya', 'Client rating', 'Ukadiriaji wa wateja')}</p>
          <p className="font-mono-num font-extrabold text-2xl text-[#071A3E] mt-1 flex items-center gap-1.5">
            <span>{Number(provider.rating || 0) > 0 ? Number(provider.rating).toFixed(1) : '—'}</span>
            <Star className="w-5 h-5 fill-[#FFC107] text-[#FFC107]" />
          </p>
        </div>
      </div>

      {/* BLOC VENDEUR / ENTREPRISE : PUBLIER DES PRODUITS DANS LE MARCHÉ */}
      {canSellInMarket && (
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <h2 className="font-display font-bold text-lg text-[#071A3E] flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-[#00C2A8]" />
            {tx(lang, 'Mes Produits dans le Marché NAYOPRO', 'Biloko na ngai na Zando NAYOPRO', 'My Products on NAYOPRO Market', 'Bidhaa Zangu Sokoni NAYOPRO')} ({products.length})
          </h2>

          {products.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {products.map((m) => (
                <div key={m.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900">{m.name}</p>
                      <p className="text-slate-500">
                        {m.stockCommune || m.commune} · {m.unit}
                        {m.stockQuantityLabel ? ` · ${tx(lang, 'Stock', 'Stock', 'Stock', 'Hifadhi')} : ${m.stockQuantityLabel}` : ''}
                        {m.isRental ? ` · ${tx(lang, 'LOCATION', 'KODEFISA', 'RENTAL', 'KUKODISHA')}` : ''}
                      </p>
                      <MultiPrice amountCdf={m.priceCdf} size="xs" className="mt-1" />
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProdId(editingProdId === m.id ? null : m.id);
                          setEditProdPrice(String(m.priceCdf));
                          setEditProdStock(m.stockQuantityLabel || '');
                        }}
                        aria-label={tx(lang, 'Modifier produit', 'Bongola eloko', 'Edit product', 'Hariri bidhaa')}
                        className="p-1.5 rounded-lg bg-slate-100 text-[#071A3E] hover:bg-slate-200"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isLocked(`prov-prod-del-${m.id}`)}
                        onClick={() => void handleDeleteProduct(m.id)}
                        aria-label={tx(lang, 'Supprimer produit', 'Longola eloko', 'Delete product', 'Futa bidhaa')}
                        className="p-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {editingProdId === m.id && (
                    <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5">
                      <input
                        type="number"
                        value={editProdPrice}
                        onChange={(e) => setEditProdPrice(e.target.value)}
                        placeholder={tx(lang, 'Prix CDF', 'Ntalo CDF', 'Price CDF', 'Bei CDF')}
                        className="w-24 rounded-lg border border-slate-300 px-2 py-1 font-mono-num"
                      />
                      <input
                        type="text"
                        value={editProdStock}
                        onChange={(e) => setEditProdStock(e.target.value)}
                        placeholder={tx(lang, 'Stock', 'Stock', 'Stock', 'Hifadhi')}
                        className="flex-1 min-w-0 rounded-lg border border-slate-300 px-2 py-1"
                      />
                      <button
                        type="button"
                        disabled={isLocked(`prov-prod-edit-${m.id}`)}
                        onClick={() => void handleSaveProductEdit(m.id)}
                        className="px-2.5 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold disabled:opacity-60"
                      >
                        <BusyLabel busy={isLocked(`prov-prod-edit-${m.id}`)} label="OK" loadingText="..." />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {isActive || products.length === 0 ? (
            <form noValidate onSubmit={handlePublishProduct} className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Publier un produit ou matériel à vendre / louer', 'Tia eloko to bisaleli ya koteka / kodefisa', 'Publish a product or equipment for sale / rent', 'Chapisha bidhaa au kifaa cha kuuza / kukodisha')}
                </h3>
                {!isActive && (
                  <span className="text-[11px] font-semibold text-amber-800">
                    {tx(lang, 'Niveau 1 : 1er produit offert (abonnement requis dès le 2e produit)', 'Niveau 1 : eloko ya liboso ofele (abonnement esengeli pona ya 2)', 'Level 1: 1st product free (subscription required from 2nd product)', 'Kiwango cha 1: bidhaa ya 1 bure (usajili unahitajika kuanzia ya 2)')}
                  </span>
                )}
              </div>
              {prodError && <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">{prodError}</div>}
              {prodSuccess && <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">{prodSuccess}</div>}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
                <div>
                  <input
                    id="prov-prod-name"
                    type="text"
                    required
                    value={prodName}
                    onChange={(e) => {
                      setProdName(e.target.value);
                      if (fieldErrors.prodName) setFieldErrors((prev) => ({ ...prev, prodName: '' }));
                    }}
                    placeholder={tx(lang, 'Nom (ex. Ciment 42.5, Sable, Groupe Électrogène)', 'Kombo (ndakisa Ciment 42.5, Zelo, Groupe)', 'Name (e.g. Cement 42.5, Sand, Generator)', 'Jina (mf. Saruji 42.5, Mchanga, Jenereta)')}
                    className={fieldErrorClass(Boolean(fieldErrors.prodName), 'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm')}
                  />
                  <FieldErrorText message={fieldErrors.prodName} />
                </div>
                <div>
                  <input
                    id="prov-prod-price"
                    type="number"
                    required
                    value={prodPrice}
                    onChange={(e) => {
                      setProdPrice(e.target.value);
                      if (fieldErrors.prodPrice) setFieldErrors((prev) => ({ ...prev, prodPrice: '' }));
                    }}
                    placeholder={tx(lang, 'Prix en CDF', 'Ntalo na CDF', 'Price in CDF', 'Bei kwa CDF')}
                    className={fieldErrorClass(Boolean(fieldErrors.prodPrice), 'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num')}
                  />
                  <FieldErrorText message={fieldErrors.prodPrice} />
                </div>
                <input
                  type="text"
                  value={prodUnit}
                  onChange={(e) => setProdUnit(e.target.value)}
                  placeholder={tx(lang, 'Unité (Sac 50kg / Camion / Jour)', 'Unité (Sac 50kg / Camion / Mokolo)', 'Unit (50kg Bag / Truck / Day)', 'Kipimo (Mfuko 50kg / Lori / Siku)')}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <select
                  value={prodVisual}
                  onChange={(e) => setProdVisual(e.target.value as MaterialVisualKey)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="sable">{tx(lang, 'Sable', 'Zelo', 'Sand', 'Mchanga')}</option>
                  <option value="ciment">{tx(lang, 'Ciment', 'Ciment', 'Cement', 'Saruji')}</option>
                  <option value="caillasse">{tx(lang, 'Caillasse', 'Mabanga', 'Crushed Stone', 'Kokoto')}</option>
                  <option value="bois">{tx(lang, 'Bois', 'Mabaya', 'Wood', 'Mbao')}</option>
                  <option value="toles">{tx(lang, 'Tôles', 'Tôles', 'Roofing Sheets', 'Mabati')}</option>
                  <option value="fer">{tx(lang, 'Fer', 'Ebende', 'Rebar / Iron', 'Chuma')}</option>
                  <option value="gravier">{tx(lang, 'Gravier', 'Gravier', 'Gravel', 'Kokoto ndogo')}</option>
                  <option value="briques">{tx(lang, 'Briques', 'Briques', 'Bricks', 'Matofali')}</option>
                  <option value="peinture">{tx(lang, 'Peinture', 'Langui', 'Paint', 'Rangi')}</option>
                  <option value="carrelage">{tx(lang, 'Carrelage', 'Carreaux', 'Tiles', 'Vigae')}</option>
                </select>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-end">
                <div className="lg:col-span-2">
                  <DrcLocationFields
                    province={prodProvince}
                    commune={prodCommune}
                    onChangeProvince={setProdProvince}
                    onChangeCommune={setProdCommune}
                    compact
                  />
                </div>
                <input
                  type="text"
                  value={prodStockQty}
                  onChange={(e) => setProdStockQty(e.target.value)}
                  placeholder={tx(lang, 'Tonnage dispo (ex. 40 Tonnes)', 'Tonne ezali (ndakisa 40 Tonnes)', 'Stock qty (e.g. 40 Tons)', 'Kiasi kilichopo (mf. Tani 40)')}
                  className="h-10 rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodDeliverToday}
                    onChange={(e) => setProdDeliverToday(e.target.checked)}
                    className="accent-[#00C2A8]"
                  />
                  {tx(lang, 'Livraison possible aujourd’hui', 'Komema ekoki lelo', 'Same-day delivery available', 'Uwasilishaji unawezekana leo')}
                </label>
                <label className="inline-flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodIsRental}
                    onChange={(e) => setProdIsRental(e.target.checked)}
                    className="accent-[#00C2A8]"
                  />
                  {tx(lang, "C'est une Location (engin / véhicule / salle / matériel)", 'Ezali Location (masini / motuka / salle / bisaleli)', 'This is a Rental (machinery / vehicle / hall / equipment)', 'Hii ni Kukodisha (mitambo / gari / ukumbi / vifaa)')}
                </label>
              </div>

              {prodIsRental && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <input
                    type="number"
                    value={prodHourCdf}
                    onChange={(e) => setProdHourCdf(e.target.value)}
                    placeholder={tx(lang, 'Tarif / Heure (CDF)', 'Ntalo / Ngonga (CDF)', 'Hourly Rate (CDF)', 'Bei / Saa (CDF)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num"
                  />
                  <input
                    type="number"
                    value={prodDayCdf}
                    onChange={(e) => setProdDayCdf(e.target.value)}
                    placeholder={tx(lang, 'Tarif / Jour (CDF)', 'Ntalo / Mokolo (CDF)', 'Daily Rate (CDF)', 'Bei / Siku (CDF)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num"
                  />
                  <input
                    type="number"
                    value={prodCautionCdf}
                    onChange={(e) => setProdCautionCdf(e.target.value)}
                    placeholder={tx(lang, 'Caution (CDF)', 'Caution (CDF)', 'Security Deposit (CDF)', 'Amana (CDF)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num"
                  />
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={isLocked('prov-prod-publish')}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold disabled:opacity-60"
                >
                  <BusyLabel
                    busy={isLocked('prov-prod-publish')}
                    label={tx(lang, 'Publier dans le Marché', 'Tia na Zando', 'Publish to Market', 'Chapisha Sokoni')}
                    loadingText={tx(lang, 'Publication...', 'Ezali kotia...', 'Publishing...', 'Inachapisha...')}
                    icon={<Plus className="w-4 h-4" />}
                  />
                </button>
              </div>
            </form>
          ) : (
            <p className="text-xs text-amber-800">
              {tx(lang, 'Niveau 1 : votre 1er produit est publié. Activez votre abonnement pour ajouter d’autres produits.', 'Niveau 1 : eloko ya liboso etiami. Fungola abonnement pona kobakisa misusu.', 'Level 1: your 1st product is published. Activate your subscription to add more products.', 'Kiwango cha 1: bidhaa yako ya 1 imechapishwa. Washa usajili kuongeza bidhaa zaidi.')}
            </p>
          )}
        </section>
      )}

      {/* DEMANDES DE DEVIS REÇUES + RÉPONDRE AVEC UN DEVIS + FACTURES */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-bold text-lg text-[#071A3E] dark:text-white">
            {tx(lang, 'Demandes Clients Reçues', 'Misala ya Bakiliya Ezwami', 'Client Requests Received', 'Maombi ya Wateja Yaliyopokelewa')} ({quotes.length})
          </h2>
          {replyFeedback && (
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
              <CheckCircle2 className="w-4 h-4" />
              {replyFeedback}
            </span>
          )}
        </div>

        {!isActive ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(
              lang,
              'Les demandes clients seront débloquées dès l’activation de votre abonnement.',
              'Misala ya bakiliya ekofungwama tango abonnement na yo ekopela.',
              'Client requests will unlock once your subscription is activated.',
              'Maombi ya wateja yatafunguliwa mara usajili wako utakapowashwa.'
            )}
          </p>
        ) : quotes.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {tx(lang, 'Aucune demande de devis reçue pour l’instant.', 'Devis moko te ezwami sikoyo.', 'No quote requests received yet.', 'Hakuna maombi ya makadirio bado.')}
          </p>
        ) : (
          <div className="space-y-3">
            {quotes.map((q) => (
              <div key={q.id} className="rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-800/40 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-[11px] font-mono-num font-bold text-[#00C2A8]">
                      {q.quoteNumber || `#${q.id}`} {q.urgency ? `· ${q.urgency}` : ''}
                    </p>
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      {q.service} · <span className="text-[#071A3E] dark:text-[#FFC107]">{q.clientName}</span>
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {q.commune} ({q.address}) · {tx(lang, 'Date souhaitée', 'Mokolo elingami', 'Requested date', 'Tarehe inayotakiwa')} : {q.desiredDate} · {tx(lang, 'Budget', 'Budget', 'Budget', 'Bajeti')} : {q.budgetCdf}
                    </p>
                    {q.problemChecklist && q.problemChecklist.length > 0 && (
                      <p className="text-xs font-semibold text-[#071A3E] dark:text-slate-200">
                        {tx(lang, 'Checklist', 'Checklist', 'Checklist', 'Orodha')} : {q.problemChecklist.join(', ')}
                      </p>
                    )}
                    <p className="text-xs text-slate-700 dark:text-slate-300">{q.details}</p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-slate-100 text-[#071A3E]">
                      {q.status}
                    </span>
                    {!q.locked && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyQuoteId(replyQuoteId === q.id ? null : q.id);
                          setReplyDesc(q.service);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
                      >
                        {tx(lang, 'RÉPONDRE AVEC UN DEVIS', 'ZONGISA NA DEVIS', 'REPLY WITH A QUOTE', 'JIBU KWA MAKADIRIO')}
                      </button>
                    )}
                    {(q.status === 'Proposé' || q.status === 'Acceptée' || q.status === 'Terminée') && !q.invoiceId && (
                      <>
                        <button
                          type="button"
                          disabled={isLocked(`prov-pay-direct-${q.id}`)}
                          onClick={() => void handleConfirmPaymentDirect(q)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-extrabold hover:bg-emerald-700 disabled:opacity-60"
                        >
                          <BusyLabel
                            busy={isLocked(`prov-pay-direct-${q.id}`)}
                            label={tx(lang, "J'ai reçu le paiement → Facture", 'Nazwi mbongo → Facture', 'Payment received → Invoice', 'Nimepokea malipo → Ankara')}
                            loadingText={tx(lang, 'Création...', 'Ezali kosala...', 'Creating...', 'Inatengeneza...')}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setInvoiceQuoteTarget(q);
                            setInvAmountCdf(String(q.proposal?.totalCdf || provider.priceCdf || 50000));
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] text-xs font-extrabold"
                        >
                          {tx(lang, 'Facture + Photo Après', 'Facture + Fɔtɔ Sima', 'Invoice + After Photo', 'Ankara + Picha Baada')}
                        </button>
                      </>
                    )}
                    {q.status === 'Acceptée' && (
                      <button
                        type="button"
                        disabled={isLocked(`prov-quote-status-${q.id}`)}
                        onClick={() => void handleQuoteStatus(q, 'Terminée')}
                        className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white text-xs font-bold disabled:opacity-60"
                      >
                        <BusyLabel
                          busy={isLocked(`prov-quote-status-${q.id}`)}
                          label={tx(lang, 'Marquer Terminée', 'Tia Esili', 'Mark Completed', 'Weka Imekamilika')}
                          loadingText={tx(lang, 'Mise à jour...', 'Ezali kobongisa...', 'Updating...', 'Inasasisha...')}
                        />
                      </button>
                    )}
                    {q.clientPhone && (
                      <a
                        href={`tel:${q.clientPhone}`}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold hover:bg-[#00b098]"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {t.callNormalBtn}
                      </a>
                    )}
                    <a
                      href={buildWhatsAppLink(
                        tx(
                          lang,
                          `Bonjour ${q.clientName}, suite à votre demande ${q.quoteNumber || q.id} sur NAYOPRO (${q.service})...`,
                          `Mbote ${q.clientName}, pona mosala na yo ${q.quoteNumber || q.id} na NAYOPRO (${q.service})...`,
                          `Hello ${q.clientName}, following your request ${q.quoteNumber || q.id} on NAYOPRO (${q.service})...`,
                          `Habari ${q.clientName}, kuhusu ombi lako ${q.quoteNumber || q.id} kwenye NAYOPRO (${q.service})...`
                        ),
                        q.clientPhone
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 text-xs font-bold text-[#071A3E] dark:text-slate-100"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-[#00C2A8]" />
                      {t.whatsappBtn}
                    </a>
                  </div>
                </div>

                {replyQuoteId === q.id && (
                  <form
                    noValidate
                    onSubmit={(e) => void handleSendQuoteProposal(e, q)}
                    className="p-3.5 rounded-xl bg-[#F5F7FB] border border-[#00C2A8]/40 space-y-2.5 text-xs"
                  >
                    <p className="font-bold text-[#071A3E]">
                      {tx(lang, 'Envoyer votre devis chiffré (0% commission) :', 'Tinda devis na yo ya ntalo (0% commission) :', 'Send your priced quote (0% commission):', 'Tuma makadirio yako ya bei (0% kamisheni):')}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-start">
                      <div className="sm:col-span-2">
                        <input
                          id={`prov-reply-desc-${q.id}`}
                          type="text"
                          required
                          value={replyDesc}
                          onChange={(e) => {
                            setReplyDesc(e.target.value);
                            if (fieldErrors[`replyDesc_${q.id}`]) {
                              setFieldErrors((prev) => ({ ...prev, [`replyDesc_${q.id}`]: '' }));
                            }
                          }}
                          placeholder={tx(lang, 'Détails prestation', 'Ndimbola ya mosala', 'Service details', 'Maelezo ya huduma')}
                          className={fieldErrorClass(Boolean(fieldErrors[`replyDesc_${q.id}`]), 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2')}
                        />
                        <FieldErrorText message={fieldErrors[`replyDesc_${q.id}`]} />
                      </div>
                      <input
                        type="text"
                        value={replyQty}
                        onChange={(e) => setReplyQty(e.target.value)}
                        placeholder={tx(lang, 'Quantité', 'Motango', 'Quantity', 'Idadi')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                      />
                      <input
                        type="date"
                        value={replyDate}
                        onChange={(e) => setReplyDate(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                      />
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-start">
                      <input
                        type="number"
                        value={replyUnitCdf}
                        onChange={(e) => setReplyUnitCdf(e.target.value)}
                        placeholder={tx(lang, 'Prix unitaire (CDF)', 'Ntalo ya moko (CDF)', 'Unit price (CDF)', 'Bei ya kimoja (CDF)')}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-num"
                      />
                      <div>
                        <input
                          id={`prov-reply-total-${q.id}`}
                          type="number"
                          required
                          value={replyTotalCdf}
                          onChange={(e) => {
                            setReplyTotalCdf(e.target.value);
                            if (fieldErrors[`replyTotal_${q.id}`]) {
                              setFieldErrors((prev) => ({ ...prev, [`replyTotal_${q.id}`]: '' }));
                            }
                          }}
                          placeholder={tx(lang, 'Prix Total (CDF) *', 'Ntalo Mobimba (CDF) *', 'Total Price (CDF) *', 'Bei ya Jumla (CDF) *')}
                          className={fieldErrorClass(Boolean(fieldErrors[`replyTotal_${q.id}`]), 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono-num')}
                        />
                        <FieldErrorText message={fieldErrors[`replyTotal_${q.id}`]} />
                      </div>
                      <button
                        type="submit"
                        disabled={replyLoading || isLocked(`prov-quote-reply-${q.id}`)}
                        className="rounded-lg bg-[#071A3E] text-white font-extrabold px-4 py-2 disabled:opacity-60"
                      >
                        <BusyLabel
                          busy={replyLoading || isLocked(`prov-quote-reply-${q.id}`)}
                          label={tx(lang, 'Envoyer le Devis', 'Tinda Devis', 'Send Quote', 'Tuma Makadirio')}
                          loadingText={tx(lang, 'Envoi...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')}
                        />
                      </button>
                    </div>
                  </form>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* MES FACTURES OFFICIELLES ÉMISES */}
      <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
        <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#00C2A8]" />
          {tx(lang, 'Factures Électroniques Officielles', 'Bafactures Officielles', 'Official Electronic Invoices', 'Ankara Rasmi za Kielektroniki')} ({invoices.length})
        </h2>
        {invoices.length === 0 ? (
          <p className="text-xs text-slate-500">
            {tx(lang, 'Aucune facture émise pour l’instant.', 'Facture moko te ebimi nanu.', 'No invoices issued yet.', 'Hakuna ankara iliyotolewa bado.')}
          </p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {invoices.map((inv) => (
              <div key={inv.id} className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-mono-num font-extrabold text-[#071A3E]">
                    {inv.invoiceNumber} · {inv.disputeFlagged
                      ? tx(lang, 'Litige signalé', 'Matata eyabisami', 'Dispute flagged', 'Mzozo umeripotiwa')
                      : tx(lang, 'Officielle', 'Officielle', 'Official', 'Rasmi')}
                  </p>
                  <p className="font-bold text-slate-900">{inv.service}</p>
                  <p className="text-slate-500">{tx(lang, 'Client', 'Mokiliya', 'Client', 'Mteja')} : {inv.clientName} ({inv.clientMatricule})</p>
                </div>
                <div className="text-right space-y-1">
                  <MultiPrice amountCdf={inv.amountCdf} size="xs" />
                  <button
                    type="button"
                    onClick={() => setSelectedInvoice(inv)}
                    className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-white font-bold"
                  >
                    {tx(lang, 'Voir / Imprimer', 'Tala / Bima', 'View / Print', 'Tazama / Chapisha')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* SECTION SPÉCIFIQUE ENTREPRISE */}
      {(provider.accountType === 'ENTREPRISE' || provider.accountCategory === 'ENTREPRISE') && (
        <div className="space-y-6">
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#071A3E]">
              {tx(lang, 'Offres Commerciales de l’Entreprise', 'Baoffres ya Mombongo ya Entreprise', 'Company Commercial Offers', 'Ofa za Kibiashara za Kampuni')}
            </h2>
            <ul className="space-y-2">
              {(provider.commercialOffers || []).map((o, idx) => (
                <li key={idx} className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl p-3">
                  {o}
                </li>
              ))}
            </ul>
            <form noValidate onSubmit={handleAddCommercialOffer} className="flex flex-col sm:flex-row gap-2 items-start">
              <div className="flex-1 w-full">
                <input
                  id="prov-offer-text"
                  type="text"
                  value={newOfferText}
                  onChange={(e) => {
                    setNewOfferText(e.target.value);
                    if (fieldErrors.offerText) setFieldErrors((prev) => ({ ...prev, offerText: '' }));
                  }}
                  placeholder={tx(lang, 'Ex. Promo fin de mois : -10% sur livraison ciment', 'Ndakisa Promo ya suka ya sanza : -10% pona ciment', 'E.g. End of month promo: -10% on cement delivery', 'Mf. Ofa ya mwisho wa mwezi: -10% kwa usafirishaji wa saruji')}
                  className={fieldErrorClass(Boolean(fieldErrors.offerText), 'w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm')}
                />
                <FieldErrorText message={fieldErrors.offerText} />
              </div>
              <button
                type="submit"
                disabled={isLocked('prov-offer-add')}
                className="px-4 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold whitespace-nowrap disabled:opacity-60"
              >
                <BusyLabel
                  busy={isLocked('prov-offer-add')}
                  label={tx(lang, 'Publier l’offre', 'Tia offre', 'Publish offer', 'Chapisha ofa')}
                  loadingText={tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...')}
                />
              </button>
            </form>
          </section>

          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-lg text-[#071A3E]">
                  {tx(lang, 'Offres d’Emploi & Suivi des Candidats', 'Misala & Bolandi ya Bakandidat', 'Job Offers & Candidate Tracking', 'Nafasi za Kazi & Ufuatiliaji wa Waombaji')} ({applications.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(lang, 'Offres publiées', 'Misala etiami', 'Published jobs', 'Kazi zilizochapishwa')} : {jobs.length}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenJobsPublish}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
              >
                <Briefcase className="w-4 h-4" />
                {tx(lang, 'Publier une Offre d’Emploi / Stage', 'Tia Mosala / Stage', 'Post a Job / Internship', 'Chapisha Kazi / Mafunzo')}
              </button>
            </div>

            {applications.length === 0 ? (
              <p className="text-xs text-slate-500">
                {tx(lang, 'Aucune candidature reçue pour le moment.', 'Candidature moko te eyaki sikoyo.', 'No applications received yet.', 'Hakuna maombi yaliyopokelewa bado.')}
              </p>
            ) : (
              <div className="space-y-3">
                {applications.map((app) => (
                  <div
                    key={app.id}
                    className="rounded-xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <p className="font-display font-bold text-sm text-slate-900">
                        {app.fullName} · <span className="text-[#071A3E]">{app.jobTitle}</span>
                      </p>
                      <p className="text-xs text-slate-500">
                        {app.commune} · {new Date(app.createdAt).toLocaleDateString(dateLocale)} · {tx(lang, 'Statut', 'Statut', 'Status', 'Hali')} :{' '}
                        <strong>{app.status}</strong>
                      </p>
                      <p className="text-xs text-slate-700">{tx(lang, 'Compétences', 'Mayele', 'Skills', 'Ujuzi')} : {app.skills}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleOpenCvWithLog(app)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-[#071A3E]"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        {tx(lang, 'Voir CV', 'Tala CV', 'View CV', 'Tazama CV')}
                      </button>
                      <button
                        type="button"
                        disabled={isLocked(`prov-app-${app.id}-Acceptée`) || isLocked(`prov-app-${app.id}-Refusée`)}
                        onClick={() => void handleApplicationDecision(app.id, 'Acceptée')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-xs font-bold disabled:opacity-60"
                      >
                        <BusyLabel
                          busy={isLocked(`prov-app-${app.id}-Acceptée`)}
                          label={tx(lang, 'Accepter', 'Ndima', 'Accept', 'Kubali')}
                          loadingText="..."
                          icon={<Check className="w-3.5 h-3.5" />}
                        />
                      </button>
                      <button
                        type="button"
                        disabled={isLocked(`prov-app-${app.id}-Acceptée`) || isLocked(`prov-app-${app.id}-Refusée`)}
                        onClick={() => void handleApplicationDecision(app.id, 'Refusée')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 text-red-700 text-xs font-bold disabled:opacity-60"
                      >
                        <BusyLabel
                          busy={isLocked(`prov-app-${app.id}-Refusée`)}
                          label={tx(lang, 'Refuser', 'Boya', 'Decline', 'Kataa')}
                          loadingText="..."
                          icon={<X className="w-3.5 h-3.5" />}
                        />
                      </button>
                      <a
                        href={buildWhatsAppLink(
                          tx(
                            lang,
                            `Bonjour ${app.fullName}, suite à votre candidature pour "${app.jobTitle}" sur NAYOPRO...`,
                            `Mbote ${app.fullName}, pona mokanda na yo ya mosala "${app.jobTitle}" na NAYOPRO...`,
                            `Hello ${app.fullName}, regarding your application for "${app.jobTitle}" on NAYOPRO...`,
                            `Habari ${app.fullName}, kuhusu ombi lako la "${app.jobTitle}" kwenye NAYOPRO...`
                          ),
                          app.whatsapp
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => handleContactCvWithLog(app)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#071A3E] text-white text-xs font-bold"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'Contacter sur WhatsApp', 'Solola na WhatsApp', 'Contact on WhatsApp', 'Wasiliana kwa WhatsApp')}
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Mes Paiements & Avis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-display font-bold text-base text-[#071A3E]">
            {tx(lang, 'Historique Paiements Abonnement', 'Histori ya Mafuti ya Abonnement', 'Subscription Payment History', 'Historia ya Malipo ya Usajili')} ({payments.length})
          </h2>
          {payments.length === 0 ? (
            <p className="text-xs text-slate-500">
              {tx(lang, 'Aucun paiement soumis pour l’instant.', 'Lifuti moko te etindami nanu.', 'No payments submitted yet.', 'Hakuna malipo yaliyowasilishwa bado.')}
            </p>
          ) : (
            payments.map((pay) => (
              <div key={pay.id} className="rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs">
                <div>
                  <p className="font-bold text-slate-900">
                    {pay.operator} · {pay.transactionRef}
                  </p>
                  <p className="text-slate-500 font-mono-num">
                    {tx(lang, 'Reçu', 'Reçu', 'Receipt', 'Risiti')} {pay.receiptCode} · {new Date(pay.createdAt).toLocaleDateString(dateLocale)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-mono-num font-bold text-[#071A3E]">
                    {formatSingleCurrency(pay.paidAmount ?? pay.amountCdf, pay.currency ?? 'CDF')}
                  </p>
                  <p className="font-semibold text-[#00C2A8]">{pay.status}</p>
                </div>
              </div>
            ))
          )}
        </section>

        <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
          <h2 className="font-display font-bold text-base text-[#071A3E]">
            {tx(lang, 'Mes Avis Clients', 'Makanisi ya Bakiliya na Ngai', 'My Client Reviews', 'Maoni ya Wateja Wangu')} ({reviews.length})
          </h2>
          {reviews.length === 0 ? (
            <p className="text-xs text-slate-500">
              {tx(lang, 'Aucun avis client pour le moment.', 'Likanisi moko te ya mokiliya sikoyo.', 'No client reviews yet.', 'Hakuna maoni ya wateja bado.')}
            </p>
          ) : (
            reviews.map((rev) => (
              <div key={rev.id} className="rounded-xl border border-slate-200 p-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900">{rev.clientName}</span>
                  <span className="font-mono-num font-bold text-[#071A3E]">{rev.rating}/5 ★</span>
                </div>
                <p className="text-slate-600">{rev.comment}</p>
              </div>
            ))
          )}
        </section>
      </div>

      {/* Modal Émission Facture Officielle NAYO-FAC */}
      {invoiceQuoteTarget && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            noValidate
            onSubmit={handleCreateOfficialInvoice}
            className="bg-white rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 my-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#071A3E]">
                {tx(lang, 'Émettre Facture NAYO-FAC', 'Bimisa Facture NAYO-FAC', 'Issue NAYO-FAC Invoice', 'Toa Ankara ya NAYO-FAC')}
              </h3>
              <button
                type="button"
                onClick={() => setInvoiceQuoteTarget(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              {tx(lang, 'Client', 'Mokiliya', 'Client', 'Mteja')} : <strong>{invoiceQuoteTarget.clientName}</strong> · {tx(lang, 'Service', 'Mosala', 'Service', 'Huduma')} : {invoiceQuoteTarget.service}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Montant Total (CDF — TVA non applicable)', 'Ntalo Mobimba (CDF — TVA ezali te)', 'Total Amount (CDF — VAT not applicable)', 'Kiasi cha Jumla (CDF — VAT haitumiki)')}
              </label>
              <input
                id="prov-inv-amount"
                type="number"
                required
                min={1000}
                value={invAmountCdf}
                onChange={(e) => {
                  setInvAmountCdf(e.target.value);
                  if (fieldErrors.invAmount) setFieldErrors((prev) => ({ ...prev, invAmount: '' }));
                }}
                className={fieldErrorClass(Boolean(fieldErrors.invAmount), 'w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num')}
              />
              <FieldErrorText message={fieldErrors.invAmount} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Moyen de paiement', 'Lolenge ya lifuti', 'Payment method', 'Njia ya malipo')}
              </label>
              <select
                value={invPaymentMethod}
                onChange={(e) => setInvPaymentMethod(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="M-Pesa">M-Pesa</option>
                <option value="Airtel Money">Airtel Money</option>
                <option value="Orange Money">Orange Money</option>
                <option value="Cash">{tx(lang, 'Espèces / Cash', 'Mbongo na maboko / Cash', 'Cash', 'Taslimu')}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Photo APRÈS prestation (optionnel)', 'Fɔtɔ SIMA ya mosala (soki olingi)', 'Photo AFTER service (optional)', 'Picha BAADA ya huduma (hiari)')}
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) {
                    handleReadFile(f, (url) => setInvAfterPhotos([url]));
                  }
                }}
                className="w-full text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={invCreating || isLocked('prov-inv-create')}
              className="w-full py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold disabled:opacity-60"
            >
              <BusyLabel
                busy={invCreating || isLocked('prov-inv-create')}
                label={tx(lang, 'Générer Facture Officielle NAYO-FAC', 'Bimisa Facture Officielle NAYO-FAC', 'Generate Official NAYO-FAC Invoice', 'Tengeneza Ankara Rasmi NAYO-FAC')}
                loadingText={tx(lang, 'Génération...', 'Ezali kobimisa...', 'Generating...', 'Inatengeneza...')}
              />
            </button>
          </form>
        </div>
      )}

      {/* Modal Facture */}
      {selectedInvoice && (
        <InvoiceModal
          invoice={selectedInvoice}
          currency={globalCurrency}
          exchangeRates={rates}
          onClose={() => setSelectedInvoice(null)}
          onUpdated={(updated) => {
            setInvoices((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
            setSelectedInvoice(updated);
          }}
        />
      )}

      {/* Modal Aperçu CV Candidat */}
      {previewCvApp && (
        <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 border border-slate-200 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg text-[#071A3E]">
                {tx(lang, 'Dossier Candidat', 'Dossier ya Mokandidat', 'Candidate File', 'Jalada la Mwombaji')} — {previewCvApp.fullName}
              </h3>
              <button type="button" onClick={() => setPreviewCvApp(null)} className="p-1.5 rounded-lg hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-xs space-y-2 text-slate-700">
              <p><strong>{tx(lang, 'Poste', 'Mosala', 'Position', 'Nafasi')} :</strong> {previewCvApp.jobTitle}</p>
              <p><strong>{tx(lang, 'Commune', 'Commune', 'Commune', 'Kata')} :</strong> {previewCvApp.commune}</p>
              <p><strong>WhatsApp :</strong> {previewCvApp.whatsapp}</p>
              <p><strong>{tx(lang, 'Compétences', 'Mayele', 'Skills', 'Ujuzi')} :</strong> {previewCvApp.skills}</p>
              <p><strong>{tx(lang, 'Présentation', 'Bolakisi', 'Summary', 'Utambulisho')} :</strong> {previewCvApp.presentation}</p>
              <p><strong>{tx(lang, 'Fichier CV', 'Fichier CV', 'CV File', 'Faili ya CV')} :</strong> {previewCvApp.cvFileName || tx(lang, 'Aucun fichier joint', 'Fichier moko te ebakisami', 'No file attached', 'Hakuna faili iliyoambatanishwa')}</p>
            </div>
            {previewCvApp.cvDataUrl && previewCvApp.cvDataUrl.startsWith('data:image/') && (
              <img src={previewCvApp.cvDataUrl} alt={tx(lang, 'CV Candidat', 'CV ya Mokandidat', 'Candidate CV', 'CV ya Mwombaji')} className="max-h-60 rounded-xl border border-slate-200 object-contain" />
            )}
            {previewCvApp.cvDataUrl && previewCvApp.cvDataUrl.startsWith('data:application/pdf') && (
              <button
                type="button"
                disabled={isLocked('prov-cv-dl')}
                onClick={() => void handleDownloadCandidateCv(previewCvApp)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold disabled:opacity-60"
              >
                <BusyLabel
                  busy={isLocked('prov-cv-dl')}
                  label={tx(lang, 'Télécharger le CV PDF', 'Kamata CV PDF', 'Download PDF CV', 'Pakua CV ya PDF')}
                  loadingText={tx(lang, 'Téléchargement...', 'Ezali kokamata...', 'Downloading...', 'Inapakua...')}
                  icon={<Download className="w-4 h-4" />}
                />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
