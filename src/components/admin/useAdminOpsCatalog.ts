import type React from 'react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { INITIAL_SITE_SETTINGS } from '../../data/kinshasaData.ts';
import { api } from '../../lib/api.ts';
import {
  broadcastCielOuvertSchedule,
  formatKinshasaClockTime,
  subscribeCielOuvertOnline,
} from '../../lib/cielOuvertSync.ts';
import {
  DEFAULT_MAX_PRICE_FILTER,
  formatSingleCurrency,
  formatSpaced,
} from '../../lib/currency.tsx';
import {
  DEFAULT_CATEGORY_PRICING,
  DEFAULT_PAYMENT_NUMBERS,
  sanitizeCategoryPricing,
  sanitizePaymentNumbers,
} from '../../lib/currencyMath.ts';
import { isFirebaseAdminSignedIn } from '../../lib/firebase.ts';
import {
  APP_SITE_VERSION,
  DEFAULT_PUB_ZONE_PRICING,
  DEFAULT_VEILLE_SECONDS,
  computeVisitorAggregates,
  deleteBannerOnline,
  deleteMaterialOnline,
  deletePartnerOnline,
  fetchAdminCandidatsOnline,
  fetchAdminDemandesOnline,
  fetchAdminSosAlertsOnline,
  fetchBroadcastsOnline,
  formatHeureCongo,
  publishBannerOnline,
  publishMaterialOnline,
  publishPartnerOnline,
  saveAppSettingsDocOnline,
  saveBroadcastMessageOnline,
  saveDepartmentsOnline,
  saveGlobalMessageOnline,
  savePaymentNumbersOnline,
  savePricingRatesOnline,
  savePubZonePricingOnline,
  saveRuntimeConfigOnline,
  saveSiteSettingsOnline,
  syncFullCatalogToFirestoreVerified,
  uploadBillboardMediaToStorage,
  verifyClientModeFromServer,
  type BroadcastMessageRecord,
  type ClientVerificationSnapshot,
  type CountryRestrictionStatus,
  type VisitorStats,
} from '../../lib/firestoreSync.ts';
import { formatTranslation, tx, useLanguage } from '../../lib/i18n.tsx';
import { buildOfficialInvoiceHtml, downloadHtmlDocument } from '../../lib/invoiceHtml.ts';
import {
  MAX_VIDEO_DURATION_SECONDS,
  compressPhotoForBillboard,
  validatePhotoFile,
  validateVideoFile,
} from '../../lib/mediaUpload.ts';
import { POSTER_TEMPLATES, renderMarketingPosterCanvas } from '../../lib/posterGenerator.ts';
import type {
  AppSettingsConfig,
  BannerDocItem,
  BillboardZonePricing,
  CategoryPriceMatrix,
  CielOuvertScheduleConfig,
  ConversationThread,
  DailyNayoReport,
  DepartmentItem,
  EspacePost,
  ExpertProfile,
  FirebaseSyncExecutionReport,
  FirebaseSyncPreview,
  FirestoreDemandeRecord,
  InvoiceRecord,
  MachineryItem,
  MaterialItem,
  MaterialOrder,
  MaterialOrderStatus,
  PartnerItem,
  PartnerPricingPlan,
  PartnerStatus,
  PaymentNumberEntry,
  PosterFormat,
  PosterTemplate,
  ProblemRequest,
  QuoteRequest,
  SiteLanguage,
  SiteSettings,
  SosAlert,
} from '../../types.ts';
import {
  type AdminCoreContext,
  type EditingDeptState,
  type EditingEspacePostState,
  getDefaultNayoReportQuestion,
  probeVideoDuration,
} from './AdminShared.ts';

export function useAdminOpsCatalog(core: AdminCoreContext) {
  const {
    lang,
    data,
    menu,
    matchesSearch,
    setActionNotice,
    setActionError,
    notifySuccess,
    notifyError,
    loadOverview,
    loadFirestoreAdminData,
    onDataChanged,
    onAppSettingsUpdated,
    onEnterClientMode,
    runLocked,
  } = core;

  const {
    tr: siteTr,
    defaultLanguage,
    enabledLanguages,
    syncAdminLanguageConfig,
  } = useLanguage();

  const [visitorStats, setVisitorStats] = useState<VisitorStats | null>(null);
  const [broadcastInput, setBroadcastInput] = useState('');
  const [broadcasting, setBroadcasting] = useState(false);
  const [broadcastsList, setBroadcastsList] = useState<BroadcastMessageRecord[]>([]);

  // BOUTON MARCHÉ CIEL OUVERT : Interrupteur Maître Boss
  const [cielOuvertSchedule, setCielOuvertSchedule] = useState<CielOuvertScheduleConfig | null>(null);
  const [togglingCielOuvert, setTogglingCielOuvert] = useState(false);

  // RÈGLE 17 — Aperçu, confirmation et résultat réel de la synchronisation Firebase
  const [firebaseSyncPreview, setFirebaseSyncPreview] = useState<FirebaseSyncPreview | null>(null);
  const [loadingSyncPreview, setLoadingSyncPreview] = useState(false);
  const [firebaseSyncReport, setFirebaseSyncReport] = useState<FirebaseSyncExecutionReport | null>(null);

  useEffect(() => {
    let active = true;
    const unsubRealtime = subscribeCielOuvertOnline(({ schedule }) => {
      if (active) setCielOuvertSchedule(schedule);
    });
    api
      .getCielOuvertState()
      .then((res) => {
        if (active && res?.schedule) setCielOuvertSchedule(res.schedule);
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubRealtime();
    };
  }, []);

  const handleToggleCielOuvertMaster = async () => {
    if (!cielOuvertSchedule) {
      setActionError('Chargement de l’état réel Firestore en cours, patientez un instant.');
      return;
    }
    try {
      setTogglingCielOuvert(true);
      const nextTarget = !cielOuvertSchedule.enabled;
      const res = await api.adminToggleCielOuvert(nextTarget);
      if (!res?.firestoreConfirmed || !res?.schedule) {
        throw new Error(
          'Enregistrement Firestore non confirmé. L’état du Marché Ciel Ouvert n’a pas été modifié.'
        );
      }
      setCielOuvertSchedule(res.schedule);
      broadcastCielOuvertSchedule(res.schedule, res.marketWindow);
      const timeStr = formatKinshasaClockTime(
        res.confirmedAtIso ? Date.parse(res.confirmedAtIso) : Date.now()
      );
      setActionNotice(
        `Enregistré pour tout le monde - ${timeStr} (Kinshasa) : ${
          res.schedule.enabled ? 'MARCHÉ ACTIVÉ' : 'MARCHÉ DÉSACTIVÉ'
        }`
      );
    } catch (e) {
      setActionError(
        e instanceof Error
          ? e.message
          : 'Erreur lors de la sauvegarde Firestore du marché Ciel Ouvert'
      );
    } finally {
      setTogglingCielOuvert(false);
    }
  };

  // Menu 4 : Devis
  const [showArchivedQuotes, setShowArchivedQuotes] = useState(false);
  const [quoteDetailModal, setQuoteDetailModal] = useState<QuoteRequest | null>(null);
  const [quotePhotosModal, setQuotePhotosModal] = useState<QuoteRequest | null>(null);
  const [quoteCallPairModal, setQuoteCallPairModal] = useState<QuoteRequest | null>(null);
  const [showCreateQuote, setShowCreateQuote] = useState(false);
  const [newQuoteClientId, setNewQuoteClientId] = useState('');
  const [newQuoteProviderId, setNewQuoteProviderId] = useState('');
  const [newQuoteService, setNewQuoteService] = useState('');
  const [newQuoteAmount, setNewQuoteAmount] = useState('');
  const [newQuoteDesc, setNewQuoteDesc] = useState('');

  // Menu 5 : Factures + Paiements + Modèle Officiel
  const [showArchivedInvoices, setShowArchivedInvoices] = useState(false);
  const [showInvoiceTemplateEditor, setShowInvoiceTemplateEditor] = useState(false);
  const [invoicePdfModal, setInvoicePdfModal] = useState<InvoiceRecord | null>(null);
  const [showCreateInvoice, setShowCreateInvoice] = useState(false);
  const [newInvClientId, setNewInvClientId] = useState('');
  const [newInvProviderId, setNewInvProviderId] = useState('');
  const [newInvService, setNewInvService] = useState('');
  const [newInvQty, setNewInvQty] = useState('1');
  const [newInvAmount, setNewInvAmount] = useState('');
  const [newInvMode, setNewInvMode] = useState<'Espèces' | 'Mobile Money' | 'Transfert Bancaire'>('Mobile Money');
  const [proofModalProvider, setProofModalProvider] = useState<{
    provider: ExpertProfile;
    payments: import('../../types.ts').SubscriptionPayment[];
  } | null>(null);

  // Menu 6 : Commandes Matériaux
  const [orderStatusFilter, setOrderStatusFilter] = useState<'ALL' | MaterialOrderStatus>('ALL');
  const [orderDetailModal, setOrderDetailModal] = useState<MaterialOrder | null>(null);

  // Menu 7 : Location Engins & Calendrier
  const [newMachName, setNewMachName] = useState('');
  const [newMachCategory, setNewMachCategory] = useState<MachineryItem['category']>('Bétonnière');
  const [newMachDayPrice, setNewMachDayPrice] = useState('');
  const [newMachHourPrice, setNewMachHourPrice] = useState('');
  const [newMachProvince, setNewMachProvince] = useState('Kinshasa');
  const [newMachCommune, setNewMachCommune] = useState('Gombe');
  const [newMachOperator, setNewMachOperator] = useState(true);
  const [newMachDesc, setNewMachDesc] = useState('');
  const [newMachPhoto, setNewMachPhoto] = useState('');
  const [creatingMach, setCreatingMach] = useState(false);
  const [rentTargetMach, setRentTargetMach] = useState<MachineryItem | null>(null);
  const [rentStartDate, setRentStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rentEndDate, setRentEndDate] = useState(() => new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [rentClientName, setRentClientName] = useState('');
  const [rentClientPhone, setRentClientPhone] = useState('');
  const [rentProvince, setRentProvince] = useState('Kinshasa');
  const [rentCommune, setRentCommune] = useState('Gombe');
  const [rentNotes, setRentNotes] = useState('');
  const [rentError, setRentError] = useState<string | null>(null);
  const [rentBusy, setRentBusy] = useState(false);
  const [calendarMach, setCalendarMach] = useState<MachineryItem | null>(null);

  // Menu 9 : Partenaires de Confiance
  const [newPartnerName, setNewPartnerName] = useState('');
  const [newPartnerSubtitle, setNewPartnerSubtitle] = useState('');
  const [newPartnerWhatsapp, setNewPartnerWhatsapp] = useState('');
  const [newPartnerUrl, setNewPartnerUrl] = useState('');
  const [newPartnerStart, setNewPartnerStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [newPartnerEnd, setNewPartnerEnd] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [newPartnerPlan, setNewPartnerPlan] = useState<PartnerPricingPlan>('MONTH_150K');
  const [newPartnerPriceCdf, setNewPartnerPriceCdf] = useState<number>(150000);
  const [newPartnerLogo, setNewPartnerLogo] = useState('');
  const [savingPartner, setSavingPartner] = useState(false);
  const [editingPartner, setEditingPartner] = useState<PartnerItem | null>(null);
  const [replacePartnerTarget, setReplacePartnerTarget] = useState<PartnerItem | null>(null);
  const [replaceName, setReplaceName] = useState('');
  const [replaceSubtitle, setReplaceSubtitle] = useState('');
  const [replaceWhatsapp, setReplaceWhatsapp] = useState('');
  const [replaceUrl, setReplaceUrl] = useState('');
  const [replaceStart, setReplaceStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [replaceEnd, setReplaceEnd] = useState(() => new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10));
  const [replaceLogo, setReplaceLogo] = useState('');

  // Menu 10 : Demandes Photo Problème
  const [problemFilter, setProblemFilter] = useState<'ALL' | ProblemRequest['status']>('ALL');
  const [problemAssignSelections, setProblemAssignSelections] = useState<Record<string, string>>({});
  const [problemZoomPhoto, setProblemZoomPhoto] = useState<string | null>(null);

  // Menu 11 : Générateur d'Affiches Haute Résolution
  const posterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [posterTemplate, setPosterTemplate] = useState<PosterTemplate>('RECHERCHE_EXPERT');
  const [posterFormat, setPosterFormat] = useState<PosterFormat>('1080x1080');
  const [posterTitle, setPosterTitle] = useState("Besoin d'un Expert Qualifié à Kinshasa ?");
  const [posterSubtitle, setPosterSubtitle] = useState('Plombier, Électricien, Maçon, Frigoriste vérifiés et disponibles 7j/7.');
  const [posterPriceLabel, setPosterPriceLabel] = useState('');
  const [posterWhatsapp, setPosterWhatsapp] = useState('+243 821 338 794');
  const [posterMatricule, setPosterMatricule] = useState('NAYOPRO-RDC');
  const [posterPhotoDataUrl, setPosterPhotoDataUrl] = useState('');
  const [posterPreviewUrl, setPosterPreviewUrl] = useState('');
  const [posterBusy, setPosterBusy] = useState(false);

  // Menu 12 : Catalogue (Départements / Services / Produits)
  const [catalogTab, setCatalogTab] = useState<'departments' | 'services' | 'products'>('departments');
  const [newDeptName, setNewDeptName] = useState('');
  const [newDeptDesc, setNewDeptDesc] = useState('');
  const [newDeptServices, setNewDeptServices] = useState('');
  const [newDeptPrice, setNewDeptPrice] = useState('');
  const [newDeptProvince, setNewDeptProvince] = useState('Kinshasa');
  const [newDeptCommune, setNewDeptCommune] = useState('Toutes');
  const [newDeptPhoto, setNewDeptPhoto] = useState('');
  const [newDeptPriority, setNewDeptPriority] = useState(false);
  const [editingDept, setEditingDept] = useState<EditingDeptState | null>(null);
  const [serviceDeptTargetId, setServiceDeptTargetId] = useState('dept-01');
  const [newServiceInput, setNewServiceInput] = useState('');
  const [newMatName, setNewMatName] = useState('');
  const [newMatPrice, setNewMatPrice] = useState('');
  const [newMatUnit, setNewMatUnit] = useState('Unité');
  const [newMatSupplier, setNewMatSupplier] = useState('NAYOPRO Marché');
  const [newMatPhone, setNewMatPhone] = useState('');
  const [newMatProvince, setNewMatProvince] = useState('Kinshasa');
  const [newMatCommune, setNewMatCommune] = useState('Gombe');
  const [newMatCategory, setNewMatCategory] = useState('Matériaux');
  const [newMatDesc, setNewMatDesc] = useState('');
  const [newMatPhoto, setNewMatPhoto] = useState('');
  const [newMatVideo, setNewMatVideo] = useState('');
  const [matUploading, setMatUploading] = useState(false);
  const [matUploadProgress, setMatUploadProgress] = useState<number | null>(null);
  const [matUploadLabel, setMatUploadLabel] = useState<string | null>(null);
  const [editingMat, setEditingMat] = useState<MaterialItem | null>(null);

  // Menu 13 : Espace NAYO
  const [espaceReplyDrafts, setEspaceReplyDrafts] = useState<Record<string, string>>({});
  const [espaceDetailModal, setEspaceDetailModal] = useState<EspacePost | null>(null);
  const [newEspaceOpen, setNewEspaceOpen] = useState(false);
  const [newEspaceType, setNewEspaceType] = useState<EspacePost['type']>('TRAVAIL');
  const [newEspaceTitle, setNewEspaceTitle] = useState('');
  const [newEspaceDesc, setNewEspaceDesc] = useState('');
  const [newEspaceProvince, setNewEspaceProvince] = useState('Kinshasa');
  const [newEspaceCommune, setNewEspaceCommune] = useState('Gombe');
  const [newEspacePriceCdf, setNewEspacePriceCdf] = useState('');
  const [newEspacePhotoUrl, setNewEspacePhotoUrl] = useState('');
  const [newEspaceVideoUrl, setNewEspaceVideoUrl] = useState('');
  const [espaceUploading, setEspaceUploading] = useState(false);
  const [espaceUploadProgress, setEspaceUploadProgress] = useState<number | null>(null);
  const [editingEspacePost, setEditingEspacePost] = useState<EditingEspacePostState | null>(null);

  // Menu 14 : SOS + Sécurité + Traçabilité
  const [convFilter, setConvFilter] = useState<'all' | 'suspect' | 'reported'>('all');
  const [conversationModal, setConversationModal] = useState<ConversationThread | null>(null);
  const [sosMapModal, setSosMapModal] = useState<SosAlert | null>(null);
  const [runningCleanup, setRunningCleanup] = useState(false);
  const [downloadingTrace, setDownloadingTrace] = useState(false);

  // Menu 15 : Assistant NAYO + Rapport Quotidien
  const [dailyReport, setDailyReport] = useState<DailyNayoReport | null>(null);
  const [reportQuestion, setReportQuestion] = useState(() => getDefaultNayoReportQuestion(lang));
  const reportQuestionCustomRef = useRef(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [selectedMissingDeptId, setSelectedMissingDeptId] = useState<Record<string, string>>({});

  // Menu 16 : Paramètres, Devises, Langues, Photo Prioritaire, Banners, Sec C Partners, Tarifs, Pays
  const [settingsForm, setSettingsForm] = useState<SiteSettings>(INITIAL_SITE_SETTINGS);
  const [savingSettings, setSavingSettings] = useState(false);
  const [maxPriceFilterInput, setMaxPriceFilterInput] = useState(String(DEFAULT_MAX_PRICE_FILTER));
  const [usdRateInput, setUsdRateInput] = useState('2300');
  const [eurRateInput, setEurRateInput] = useState('2650');
  const [savingRates, setSavingRates] = useState(false);
  const [savingAppSettings, setSavingAppSettings] = useState(false);
  const [priceExpertInput, setPriceExpertInput] = useState('10000');
  const [priceVendeurInput, setPriceVendeurInput] = useState('10000');
  const [priceFournisseurInput, setPriceFournisseurInput] = useState('15000');
  const [priceEntrepriseInput, setPriceEntrepriseInput] = useState('25000');
  const [mpesaNumberInput, setMpesaNumberInput] = useState('+243 821 338 794');
  const [mpesaNameInput, setMpesaNameInput] = useState('NAYOPRO / Direction');
  const [globalMsgTitleInput, setGlobalMsgTitleInput] = useState("Période gratuite jusqu'en Janvier");
  const [globalMsgSubtitleInput, setGlobalMsgSubtitleInput] = useState("Inscription gratuite - Abonnement payant à partir de Janvier");
  const [globalMsgEnabledInput, setGlobalMsgEnabledInput] = useState(true);
  const [savingPricingRates, setSavingPricingRates] = useState(false);

  const [countrySearchQuery, setCountrySearchQuery] = useState('');
  const [countryFilterStatus, setCountryFilterStatus] = useState<'ALL' | CountryRestrictionStatus>('ALL');
  const [savingBlockedCountries, setSavingBlockedCountries] = useState(false);
  const [updatingCountryCode, setUpdatingCountryCode] = useState<string | null>(null);

  const [defaultLanguageInput, setDefaultLanguageInput] = useState<SiteLanguage>(defaultLanguage || 'fr');
  const [enabledLanguagesInput, setEnabledLanguagesInput] = useState<SiteLanguage[]>(
    enabledLanguages && enabledLanguages.length > 0 ? enabledLanguages : ['fr', 'en', 'ln', 'sw', 'pt', 'es']
  );
  const [savingLanguageSettings, setSavingLanguageSettings] = useState(false);

  const [categoryPricingState, setCategoryPricingState] = useState<CategoryPriceMatrix>(DEFAULT_CATEGORY_PRICING);
  const [adZonePricing, setAdZonePricing] = useState<BillboardZonePricing>(DEFAULT_PUB_ZONE_PRICING);
  const [savingAdZonePricing, setSavingAdZonePricing] = useState(false);
  const [enteringClientMode, setEnteringClientMode] = useState(false);

  const [paymentNumbersList, setPaymentNumbersList] = useState<PaymentNumberEntry[]>(DEFAULT_PAYMENT_NUMBERS);
  const [newOpName, setNewOpName] = useState<PaymentNumberEntry['operator']>('Airtel Money');
  const [newOpPhone, setNewOpPhone] = useState('');
  const [newOpAccountName, setNewOpAccountName] = useState('');
  const [savingPaymentNumbers, setSavingPaymentNumbers] = useState(false);

  const [priorityPhotoInput, setPriorityPhotoInput] = useState('');
  const [priorityTitleInput, setPriorityTitleInput] = useState('');
  const [priorityLinkInput, setPriorityLinkInput] = useState('');
  const [savingPriorityPhoto, setSavingPriorityPhoto] = useState(false);

  const [bannersList, setBannersList] = useState<BannerDocItem[]>([]);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerTitleInput, setBannerTitleInput] = useState('');
  const [bannerPhotoInput, setBannerPhotoInput] = useState('');
  const [bannerWhatsappInput, setBannerWhatsappInput] = useState('');
  const [bannerDescInput, setBannerDescInput] = useState('');
  const [savingBanner, setSavingBanner] = useState(false);

  const [partnersFirestoreList, setPartnersFirestoreList] = useState<PartnerItem[]>([]);
  const [secCPartnerName, setSecCPartnerName] = useState('');
  const [secCPartnerLogo, setSecCPartnerLogo] = useState('');
  const [secCPartnerWhatsapp, setSecCPartnerWhatsapp] = useState('');
  const [savingSecCPartner, setSavingSecCPartner] = useState(false);
  const [credCurrentPass, setCredCurrentPass] = useState('');
  const [credNewWhatsapp, setCredNewWhatsapp] = useState('');
  const [credNewPass, setCredNewPass] = useState('');
  const [savingCreds, setSavingCreds] = useState(false);

  // Sync Firebase Admin records
  const [syncingFirestore, setSyncingFirestore] = useState(false);
  const [verifyingClient, setVerifyingClient] = useState(false);
  const [clientVerifyReport, setClientVerifyReport] = useState<ClientVerificationSnapshot | null>(null);
  const [firestoreSosAlerts, setFirestoreSosAlerts] = useState<Awaited<ReturnType<typeof fetchAdminSosAlertsOnline>>>([]);
  const [firestoreCandidats, setFirestoreCandidats] = useState<Awaited<ReturnType<typeof fetchAdminCandidatsOnline>>>([]);
  const [firestoreDemandes, setFirestoreDemandes] = useState<FirestoreDemandeRecord[]>([]);
  const [loadingFirestoreAdmin, setLoadingFirestoreAdmin] = useState(false);

  useEffect(() => {
    if (!reportQuestionCustomRef.current) {
      setReportQuestion(getDefaultNayoReportQuestion(lang));
    }
    void api
      .getNayoDailyReport(lang)
      .then((repRes) => {
        if (repRes?.report) setDailyReport(repRes.report);
      })
      .catch(() => {});
  }, [lang]);

  useEffect(() => {
    if (menu !== 'posters') return;
    const canvas = posterCanvasRef.current;
    if (!canvas) return;
    let active = true;
    void renderMarketingPosterCanvas(canvas, {
      template: posterTemplate,
      format: posterFormat,
      title: posterTitle,
      subtitle: posterSubtitle,
      priceLabel: posterPriceLabel,
      whatsapp: posterWhatsapp,
      matricule: posterMatricule,
      photoDataUrl: posterPhotoDataUrl,
      siteLogoDataUrl: settingsForm.logoDataUrl,
      siteName: settingsForm.siteName || 'NAYOPRO',
    }).then((dataUrl) => {
      if (active && dataUrl) setPosterPreviewUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [
    menu,
    posterTemplate,
    posterFormat,
    posterTitle,
    posterSubtitle,
    posterPriceLabel,
    posterWhatsapp,
    posterMatricule,
    posterPhotoDataUrl,
    settingsForm.logoDataUrl,
    settingsForm.siteName,
  ]);

  const handleCreatePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPartnerName.trim()) return;
    setSavingPartner(true);
    setActionError(null);
    try {
      const res = await api.adminCreatePartner({
        name: newPartnerName.trim(),
        subtitle: newPartnerSubtitle.trim() || undefined,
        whatsapp: newPartnerWhatsapp.trim() || undefined,
        url: newPartnerUrl.trim() || undefined,
        contractStartDate: newPartnerStart || undefined,
        contractEndDate: newPartnerEnd || undefined,
        partnerPlan: newPartnerPlan,
        partnerPriceCdf: newPartnerPriceCdf,
        logoDataUrl: newPartnerLogo || undefined,
      });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      setNewPartnerName('');
      setNewPartnerSubtitle('');
      setNewPartnerWhatsapp('');
      setNewPartnerUrl('');
      setNewPartnerLogo('');
      notifySuccess(tx(lang, `Partenaire « ${res.partner.name} » · Publié avec succès - ${formatHeureCongo()}`, `Moninga « ${res.partner.name} » · Abimi - ${formatHeureCongo()}`, `Partner "${res.partner.name}" · Published - ${formatHeureCongo()}`, `Mshirika "${res.partner.name}" - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Ajout partenaire impossible pour le moment.', 'Kobakisa moninga eboyami.', 'Partner creation failed.', 'Hitilafu ya kuongeza mshirika.'));
    } finally {
      setSavingPartner(false);
    }
  };

  const handleUpdatePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPartner) return;
    setSavingPartner(true);
    setActionError(null);
    try {
      const res = await api.adminUpdatePartner(editingPartner.id, {
        name: editingPartner.name.trim(),
        subtitle: editingPartner.subtitle?.trim() || undefined,
        whatsapp: editingPartner.whatsapp?.trim() || undefined,
        url: editingPartner.url?.trim() || undefined,
        status: editingPartner.status,
        active: editingPartner.active,
        contractStartDate: editingPartner.contractStartDate || undefined,
        contractEndDate: editingPartner.contractEndDate || undefined,
        partnerPlan: editingPartner.partnerPlan || 'MONTH_150K',
        partnerPriceCdf: editingPartner.partnerPriceCdf,
        logoDataUrl: editingPartner.logoDataUrl || undefined,
      });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      setEditingPartner(null);
      notifySuccess(tx(lang, `Partenaire mis à jour - ${formatHeureCongo()}`, `Moninga abongisami - ${formatHeureCongo()}`, `Partner updated - ${formatHeureCongo()}`, `Mshirika amesasishwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Mise à jour partenaire impossible.', 'Kobongola moninga eboyami.', 'Partner update failed.', 'Hitilafu ya kusasisha mshirika.'));
    } finally {
      setSavingPartner(false);
    }
  };

  const handleTogglePartnerPause = async (p: PartnerItem) => {
    setActionError(null);
    try {
      const currentlyActive = p.active && (p.status || 'ACTIF') === 'ACTIF';
      const nextStatus: PartnerStatus = currentlyActive ? 'EN_PAUSE' : 'ACTIF';
      const res = await api.adminUpdatePartner(p.id, { active: !currentlyActive, status: nextStatus });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      notifySuccess(tx(lang, `Partenaire « ${p.name} » (${nextStatus}) - ${formatHeureCongo()}`, `Moninga « ${p.name} » (${nextStatus}) - ${formatHeureCongo()}`, `Partner "${p.name}" (${nextStatus}) - ${formatHeureCongo()}`, `Mshirika "${p.name}" (${nextStatus}) - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Changement de statut impossible.', 'Kobongola statut eboyami.', 'Partner status change failed.', 'Hitilafu ya kubadilisha hali.'));
    }
  };

  const handleReplacePartnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replacePartnerTarget || !replaceName.trim()) return;
    setSavingPartner(true);
    setActionError(null);
    try {
      const res = await api.adminReplacePartner(replacePartnerTarget.id, {
        name: replaceName.trim(),
        subtitle: replaceSubtitle.trim() || undefined,
        whatsapp: replaceWhatsapp.trim() || undefined,
        url: replaceUrl.trim() || undefined,
        contractStartDate: replaceStart || undefined,
        contractEndDate: replaceEnd || undefined,
        logoDataUrl: replaceLogo || undefined,
      });
      await publishPartnerOnline(res.partner, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
      setReplacePartnerTarget(null);
      setReplaceName('');
      setReplaceSubtitle('');
      setReplaceWhatsapp('');
      setReplaceUrl('');
      setReplaceLogo('');
      notifySuccess(tx(lang, `Partenaire remplacé - ${formatHeureCongo()}`, `Moninga akitisami - ${formatHeureCongo()}`, `Partner replaced - ${formatHeureCongo()}`, `Mshirika amebadilishwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Remplacement partenaire impossible.', 'Kokitisa moninga eboyami.', 'Partner replacement failed.', 'Hitilafu ya kubadilisha mshirika.'));
    } finally {
      setSavingPartner(false);
    }
  };

  const handleDeletePartner = async (p: PartnerItem) => {
    setActionError(null);
    try {
      await api.adminDeletePartner(p.id);
      await deletePartnerOnline(p.id).catch(() => null);
      notifySuccess(tx(lang, `Partenaire « ${p.name} » supprimé - ${formatHeureCongo()}`, `Moninga « ${p.name} » elongwami - ${formatHeureCongo()}`, `Partner "${p.name}" deleted - ${formatHeureCongo()}`, `Mshirika "${p.name}" amefutwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Suppression partenaire impossible.', 'Kolongola moninga eboyami.', 'Partner deletion failed.', 'Hitilafu ya kufuta mshirika.'));
    }
  };

  const handleProblemRequestAction = async (
    reqItem: ProblemRequest,
    action: 'ASSIGN' | 'RESOLVE' | 'REFUSE',
    assignedProviderId?: string,
    createQuote = false
  ) => {
    setActionNotice(null);
    try {
      const res = await api.adminProblemRequestAction(reqItem.id, {
        action,
        assignedProviderId,
        createQuote,
      });
      setActionNotice(
        createQuote && res.quote
          ? tx(lang, `Devis ${res.quote.quoteNumber} créé et envoyé pour ${reqItem.requestNumber}.`, `Devis ${res.quote.quoteNumber} esalami mpe etindami mpo na ${reqItem.requestNumber}.`, `Quote ${res.quote.quoteNumber} created and sent for ${reqItem.requestNumber}.`, `Makadirio ${res.quote.quoteNumber} yametumwa.`)
          : tx(lang, `Demande ${reqItem.requestNumber} mise à jour (${res.problemRequest.status}).`, `Bosɛngi ${reqItem.requestNumber} ebongisami (${res.problemRequest.status}).`, `Request ${reqItem.requestNumber} updated (${res.problemRequest.status}).`, `Ombi ${reqItem.requestNumber} limesasishwa.`)
      );
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur action demande Photo Problème.', 'Libunga na bosɛngi Photo ya Likambo.', 'Error on Problem Photo request.', 'Hitilafu kwenye ombi la Picha.'));
    }
  };

  const handleConvertQuoteToInvoice = async (q: QuoteRequest) => {
    setActionNotice(null);
    try {
      const res = await api.adminConvertQuoteToInvoice(q.id);
      setActionNotice(tx(lang, `Devis ${q.quoteNumber || q.id} transformé en Facture ${res.invoice.invoiceNumber} en 1 clic !`, `Devis ${q.quoteNumber || q.id} ekómi Facture ${res.invoice.invoiceNumber} !`, `Quote ${q.quoteNumber || q.id} converted to Invoice ${res.invoice.invoiceNumber}!`, `Makadirio yamegeuzwa kuwa Ankara ${res.invoice.invoiceNumber}!`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur conversion devis en facture.', 'Libunga na kobongola devis na facture.', 'Error converting quote to invoice.', 'Hitilafu ya kugeuza makadirio.'));
    }
  };

  const handleUpdateMaterialOrderStatus = async (order: MaterialOrder, status: MaterialOrderStatus) => {
    try {
      await api.adminUpdateMaterialOrderStatus(order.id, status);
      setActionNotice(tx(lang, `Commande ${order.orderNumber || order.id} passée au statut ${status}.`, `Komande ${order.orderNumber || order.id} ekómi ${status}.`, `Order ${order.orderNumber || order.id} updated to ${status}.`, `Agizo ${order.orderNumber || order.id} ni ${status}.`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur mise à jour commande.', 'Libunga na kobongisa komande.', 'Order update error.', 'Hitilafu ya kusasisha agizo.'));
    }
  };

  const handleCreateMachinery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMachName.trim() || !Number(newMachDayPrice)) return;
    setCreatingMach(true);
    try {
      await api.adminCreateMachinery({
        name: newMachName.trim(),
        category: newMachCategory,
        pricePerDayCdf: Number(newMachDayPrice),
        pricePerHourCdf: Number(newMachHourPrice) || Math.round(Number(newMachDayPrice) / 8),
        province: newMachProvince,
        commune: newMachCommune,
        operatorIncluded: newMachOperator,
        description: newMachDesc.trim() || undefined,
        photoDataUrl: newMachPhoto || undefined,
      });
      setNewMachName('');
      setNewMachDayPrice('');
      setNewMachHourPrice('');
      setNewMachDesc('');
      setNewMachPhoto('');
      setActionNotice(tx(lang, 'Engin BTP ajouté à la flotte NAYOPRO.', 'Engin BTP ebakisami na flotte NAYOPRO.', 'BTP equipment added to NAYOPRO fleet.', 'Mtambo umeongezwa kwenye kundi.'));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur ajout engin.', 'Libunga na kobakisa engin.', 'Error adding equipment.', 'Hitilafu ya kuongeza mtambo.'));
    } finally {
      setCreatingMach(false);
    }
  };

  const handleRentMachinerySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rentTargetMach) return;
    setRentError(null);
    setRentBusy(true);
    try {
      const res = await api.adminRentMachinery(rentTargetMach.id, {
        startDate: rentStartDate,
        endDate: rentEndDate,
        clientName: rentClientName.trim(),
        clientPhone: rentClientPhone.trim(),
        province: rentProvince,
        commune: rentCommune,
        notes: rentNotes.trim() || undefined,
      });
      setRentTargetMach(null);
      setRentClientName('');
      setRentClientPhone('');
      setRentNotes('');
      setActionNotice(tx(lang, `Location ${res.rental.rentalNumber} enregistrée pour ${res.machinery.name}.`, `Location ${res.rental.rentalNumber} ekomami mpo na ${res.machinery.name}.`, `Rental ${res.rental.rentalNumber} recorded for ${res.machinery.name}.`, `Ukodishaji ${res.rental.rentalNumber} umehifadhiwa.`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setRentError(err instanceof Error ? err.message : tx(lang, 'Erreur réservation engin.', 'Libunga na kosomba engin.', 'Equipment booking error.', 'Hitilafu ya kuhifadhi mtambo.'));
    } finally {
      setRentBusy(false);
    }
  };

  const handleReturnRental = async (rentalId: string) => {
    try {
      await api.adminReturnMachineryRental(rentalId);
      setActionNotice(tx(lang, 'Engin marqué rendu et remis DISPO immédiatement.', 'Engin ezongi mpe ekómi DISPO sikoyo.', 'Equipment marked returned and set AVAILABLE immediately.', 'Mtambo umerudishwa na uko tayari.'));
      loadOverview();
      onDataChanged();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur retour engin.', 'Libunga na kozongisa engin.', 'Equipment return error.', 'Hitilafu ya kurudisha mtambo.'));
    }
  };

  const handleDownloadPosterPng = (dataUrl: string, filename = `affiche-nayopro-${posterFormat}.png`) => {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleSavePoster = async () => {
    setPosterBusy(true);
    try {
      await api.adminCreatePoster({
        template: posterTemplate,
        format: posterFormat,
        title: posterTitle.trim() || POSTER_TEMPLATES[posterTemplate].label,
        subtitle: posterSubtitle.trim() || POSTER_TEMPLATES[posterTemplate].defaultSubtitle,
        priceLabel: posterPriceLabel.trim() || undefined,
        whatsapp: posterWhatsapp.trim() || settingsForm.supportWhatsapp || '+243 821 338 794',
        matricule: posterMatricule.trim() || undefined,
        photoDataUrl: posterPhotoDataUrl || undefined,
        previewDataUrl: posterPreviewUrl || undefined,
      });
      setActionNotice(tx(lang, 'Affiche HD sauvegardée dans la galerie officielle NAYOPRO !', 'Affiche HD ebombami na galerie officielle NAYOPRO !', 'HD Poster saved in official NAYOPRO gallery!', 'Bango la HD limehifadhiwa!'));
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur sauvegarde affiche.', 'Libunga na kobomba affiche.', 'Error saving poster.', 'Hitilafu ya kuhifadhi bango.'));
    } finally {
      setPosterBusy(false);
    }
  };

  const handleSaveCredentialsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credCurrentPass) {
      setActionNotice('Entrez le mot de passe actuel pour modifier les identifiants Fondateur.');
      return;
    }
    const cleanWhatsapp = credNewWhatsapp.trim();
    if (cleanWhatsapp && cleanWhatsapp.replace(/\D/g, '').length < 8) {
      setActionNotice('Numéro WhatsApp du Fondateur invalide (minimum 8 chiffres).');
      return;
    }
    if (
      credNewPass &&
      (credNewPass.length < 12 ||
        !/[a-z]/.test(credNewPass) ||
        !/[A-Z]/.test(credNewPass) ||
        !/\d/.test(credNewPass) ||
        !/[^A-Za-z0-9]/.test(credNewPass))
    ) {
      setActionNotice('Le nouveau mot de passe Admin doit contenir au moins 12 caractères (majuscule, minuscule, chiffre et caractère spécial).');
      return;
    }
    setSavingCreds(true);
    try {
      const res = await api.adminUpdateCredentials({
        currentPassword: credCurrentPass,
        newWhatsapp: cleanWhatsapp || undefined,
        newPassword: credNewPass || undefined,
      });
      setActionNotice(res.message);
      setCredCurrentPass('');
      setCredNewPass('');
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : 'Erreur mise à jour identifiants.');
    } finally {
      setSavingCreds(false);
    }
  };

  const handleCreateQuoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newQuoteProviderId || !newQuoteService.trim()) return;
    try {
      await api.adminCreateQuote({
        clientId: newQuoteClientId || undefined,
        providerId: newQuoteProviderId,
        service: newQuoteService.trim(),
        details: newQuoteDesc.trim() || newQuoteService.trim(),
        budgetCdf: newQuoteAmount.trim() || 'À discuter',
      });
      setShowCreateQuote(false);
      setNewQuoteService('');
      setNewQuoteAmount('');
      setNewQuoteDesc('');
      setActionNotice(tx(lang, 'Devis NAYO-DEV créé par l’Administrateur.', 'Devis NAYO-DEV esalami na Administrateur.', 'NAYO-DEV quote created by Administrator.', 'Makadirio NAYO-DEV yameundwa.'));
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur création devis.', 'Libunga na kosala devis.', 'Quote creation error.', 'Hitilafu ya kuunda makadirio.'));
    }
  };

  const handleCreateInvoiceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newInvProviderId || !newInvService.trim() || !Number(newInvAmount)) return;
    const qty = Math.max(1, Number(newInvQty) || 1);
    const unitOrTotal = Number(newInvAmount);
    try {
      await api.adminCreateInvoice({
        clientId: newInvClientId || undefined,
        providerId: newInvProviderId,
        service: newInvService.trim(),
        quantity: qty,
        unitPriceCdf: Math.round(unitOrTotal / qty),
        amountCdf: unitOrTotal,
        paymentMethod: newInvMode,
      });
      setShowCreateInvoice(false);
      setNewInvService('');
      setNewInvQty('1');
      setNewInvAmount('');
      setActionNotice(tx(lang, 'Facture NAYO-FAC créée (TVA non applicable).', 'Facture NAYO-FAC esalami (TVA ezali te).', 'NAYO-FAC invoice created (VAT not applicable).', 'Ankara NAYO-FAC imeundwa.'));
      loadOverview();
    } catch (err) {
      setActionNotice(err instanceof Error ? err.message : tx(lang, 'Erreur création facture.', 'Libunga na kosala facture.', 'Invoice creation error.', 'Hitilafu ya kuunda ankara.'));
    }
  };

  const handleAddDept = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('dept-add', async () => {
      const res = await api.adminAddDepartment({
        name: newDeptName,
        description: newDeptDesc,
        services: newDeptServices,
        priority: newDeptPriority,
        basePriceCdf: Number(newDeptPrice) || undefined,
        province: newDeptProvince || undefined,
        commune: newDeptCommune || undefined,
        photoDataUrl: newDeptPhoto || undefined,
      });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setNewDeptName('');
      setNewDeptDesc('');
      setNewDeptServices('');
      setNewDeptPrice('');
      setNewDeptPhoto('');
      setActionNotice(tx(lang, 'Départements & Services : élément ajouté et sauvegardé.', 'Départements & Services : eloko ebakisami mpe ebombami.', 'Departments & Services: item added and saved.', 'Idara na Huduma: kipengee kimeongezwa.'));
      loadOverview();
      onDataChanged();
    });
  };

  const handleSaveEditDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingDept) return;
    await runLocked('dept-edit', async () => {
      const res = await api.adminUpdateDepartment(editingDept.id, {
        name: editingDept.name,
        description: editingDept.description,
        services: editingDept.services,
        priority: editingDept.priority,
        basePriceCdf: Number(editingDept.basePriceCdf) || 0,
        province: editingDept.province,
        commune: editingDept.commune,
        photoDataUrl: editingDept.photoDataUrl || undefined,
      });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setEditingDept(null);
      setActionNotice(tx(lang, 'Départements & Services : élément mis à jour et sauvegardé.', 'Départements & Services : eloko ebongisami mpe ebombami.', 'Departments & Services: item updated and saved.', 'Idara na Huduma: kipengee kimesasishwa.'));
      loadOverview();
      onDataChanged();
    });
  };

  const handleAddServiceToDept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!data || !newServiceInput.trim()) return;
    await runLocked('dept-add-srv', async () => {
      const dept = data.departments.find((d) => d.id === serviceDeptTargetId);
      if (!dept) return;
      const updated = Array.from(new Set([...dept.services, newServiceInput.trim()]));
      const res = await api.adminUpdateDepartment(dept.id, { services: updated.join(', ') });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setNewServiceInput('');
      setActionNotice(tx(lang, `Service « ${newServiceInput.trim()} » ajouté à ${dept.name}.`, `Mosala « ${newServiceInput.trim()} » ebakisami na ${dept.name}.`, `Service "${newServiceInput.trim()}" added to ${dept.name}.`, `Huduma "${newServiceInput.trim()}" imeongezwa.`));
      loadOverview();
      onDataChanged();
    });
  };

  const handleRemoveServiceFromDept = async (dept: DepartmentItem, srv: string) => {
    await runLocked(`dept-rm-srv-${dept.id}-${srv}`, async () => {
      const updated = dept.services.filter((s) => s !== srv);
      const res = await api.adminUpdateDepartment(dept.id, { services: updated.join(', ') });
      await saveDepartmentsOnline(res.departments, { requireGoogleAuth: false }).catch(() => {});
      setActionNotice(tx(lang, `Service « ${srv} » retiré de ${dept.name}.`, `Mosala « ${srv} » elongwami na ${dept.name}.`, `Service "${srv}" removed from ${dept.name}.`, `Huduma "${srv}" imeondolewa.`));
      loadOverview();
      onDataChanged();
    });
  };

  const handleUploadMaterialMedia = async (
    file: File | null,
    kind: 'PHOTO' | 'VIDEO',
    target: 'CREATE' | 'EDIT'
  ) => {
    if (!file) return;
    setActionError(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
    } else {
      const check = validateVideoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
      const dur = await probeVideoDuration(file).catch(() => 15);
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setActionError(`Vidéo trop longue (${dur}s, max 5 min).`);
        return;
      }
    }
    setMatUploading(true);
    setMatUploadProgress(0);
    setMatUploadLabel(`Envoi ${file.name}...`);
    try {
      const source = kind === 'PHOTO' ? await compressPhotoForBillboard(file) : file;
      const uploadedUrl = await uploadBillboardMediaToStorage(source, {
        onStatusNotice: (notice) => setMatUploadLabel(notice),
        onProgress: (pct) => {
          setMatUploadProgress(pct);
          setMatUploadLabel(`${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} produit : ${pct}%`);
        },
      });
      if (target === 'CREATE') {
        if (kind === 'PHOTO') setNewMatPhoto(uploadedUrl);
        else setNewMatVideo(uploadedUrl);
      } else {
        setEditingMat((prev) =>
          prev
            ? {
                ...prev,
                ...(kind === 'PHOTO'
                  ? { photoUrl: uploadedUrl, photoDataUrl: uploadedUrl }
                  : { videoUrl: uploadedUrl, videoDataUrl: uploadedUrl }),
              }
            : prev
        );
      }
      setActionNotice(tx(lang, `${kind === 'PHOTO' ? 'Photo' : 'Vidéo'} produit prête ✓`, `${kind === 'PHOTO' ? 'Fɔtɔ' : 'Video'} ya eloko ezali tayari ✓`, `Product ${kind.toLowerCase()} ready ✓`, 'Faili la bidhaa tayari ✓'));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec envoi média produit.');
    } finally {
      setMatUploading(false);
      setMatUploadProgress(null);
      setMatUploadLabel(null);
    }
  };

  const handleCreateMaterialSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMatName.trim() || !Number(newMatPrice)) return;
    setActionError(null);
    try {
      const res = await api.adminCreateMaterial({
        name: newMatName.trim(),
        priceCdf: Number(newMatPrice),
        unit: newMatUnit.trim() || 'Unité',
        supplier: newMatSupplier.trim() || 'NAYOPRO Marché',
        sellerPhone: newMatPhone.trim() || undefined,
        province: newMatProvince,
        commune: newMatCommune,
        category: newMatCategory,
        description: newMatDesc.trim() || undefined,
        photoUrl: newMatPhoto || undefined,
        photoDataUrl: newMatPhoto || undefined,
        videoUrl: newMatVideo || undefined,
        inStock: true,
      });
      await publishMaterialOnline(res.material, { requireGoogleAuth: false }).catch(() => {});
      setNewMatName('');
      setNewMatPrice('');
      setNewMatDesc('');
      setNewMatPhoto('');
      setNewMatVideo('');
      notifySuccess(tx(lang, `Produit ajouté · Publié sur le Marché - ${formatHeureCongo()}`, `Eloko ebakisami · Ebimi na Zando - ${formatHeureCongo()}`, `Product added · Published - ${formatHeureCongo()}`, `Bidhaa imeongezwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur ajout produit.', 'Libunga kobakisa eloko.', 'Product addition failed.', 'Hitilafu ya kuongeza bidhaa.'));
    }
  };

  const handleSaveEditMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMat) return;
    setActionError(null);
    try {
      const res = await api.adminUpdateMaterial(editingMat.id, {
        name: editingMat.name,
        category: editingMat.category,
        priceCdf: editingMat.priceCdf,
        unit: editingMat.unit,
        supplier: editingMat.supplier,
        sellerPhone: editingMat.sellerPhone || editingMat.whatsapp || undefined,
        province: editingMat.province,
        commune: editingMat.commune,
        stockCommune: editingMat.stockCommune || editingMat.commune,
        description: editingMat.description,
        inStock: editingMat.inStock,
        photoUrl: editingMat.photoUrl || editingMat.photoDataUrl || '',
        photoDataUrl: editingMat.photoDataUrl || editingMat.photoUrl || '',
        videoUrl: editingMat.videoUrl || editingMat.videoDataUrl || '',
      });
      await publishMaterialOnline(res.material, { requireGoogleAuth: false }).catch(() => {});
      setEditingMat(null);
      notifySuccess(tx(lang, `Produit modifié et sauvegardé - ${formatHeureCongo()}`, `Eloko ebongisami mpe ebombami - ${formatHeureCongo()}`, `Product updated - ${formatHeureCongo()}`, `Bidhaa imesasishwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur modification produit.', 'Libunga kobongola eloko.', 'Product edit failed.', 'Hitilafu ya kuhariri bidhaa.'));
    }
  };

  const handleDeleteMaterial = async (matId: string) => {
    setActionError(null);
    try {
      await api.adminDeleteMaterial(matId);
      await deleteMaterialOnline(matId).catch(() => {});
      notifySuccess(tx(lang, `Produit supprimé - ${formatHeureCongo()}`, `Eloko elongwami - ${formatHeureCongo()}`, `Product deleted - ${formatHeureCongo()}`, `Bidhaa imefutwa - ${formatHeureCongo()}`));
      loadOverview();
      onDataChanged();
    } catch (err) {
      notifyError(err, tx(lang, 'Erreur suppression produit.', 'Libunga kolongola eloko.', 'Product deletion failed.', 'Hitilafu ya kufuta bidhaa.'));
    }
  };

  const handleCreateEspaceAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEspaceTitle.trim() || newEspaceDesc.trim().length < 5) {
      setActionError('Titre et description (min 5 caractères) requis pour Espace NAYO.');
      return;
    }
    setActionError(null);
    try {
      await api.adminCreateEspacePost({
        type: newEspaceType,
        title: newEspaceTitle.trim(),
        description: newEspaceDesc.trim(),
        province: newEspaceProvince,
        commune: newEspaceCommune,
        priceCdf: newEspacePriceCdf ? Number(newEspacePriceCdf) : null,
        photoDataUrl: newEspacePhotoUrl || undefined,
        videoUrl: newEspaceVideoUrl || undefined,
        pinned: true,
      });
      setNewEspaceTitle('');
      setNewEspaceDesc('');
      setNewEspacePriceCdf('');
      setNewEspacePhotoUrl('');
      setNewEspaceVideoUrl('');
      setNewEspaceOpen(false);
      notifySuccess('Publication Espace NAYO créée et épinglée.');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur création publication Espace NAYO.');
    }
  };

  const handleSaveEditEspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEspacePost) return;
    setActionError(null);
    try {
      await api.adminModerateEspace(editingEspacePost.id, 'edit', {
        type: editingEspacePost.type,
        title: editingEspacePost.title.trim(),
        description: editingEspacePost.description.trim(),
        province: editingEspacePost.province.trim(),
        commune: editingEspacePost.commune.trim(),
        priceCdf: editingEspacePost.priceCdf.trim() ? Number(editingEspacePost.priceCdf) : null,
        photoDataUrl: editingEspacePost.photoDataUrl,
        videoUrl: editingEspacePost.videoUrl,
      });
      setEditingEspacePost(null);
      notifySuccess('Publication Espace NAYO modifiée.');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      notifyError(err, 'Erreur modification publication Espace NAYO.');
    }
  };

  const handleEspaceMediaUpload = async (
    file: File | null,
    kind: 'PHOTO' | 'VIDEO',
    target: 'CREATE' | 'EDIT'
  ) => {
    if (!file) return;
    setActionError(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
    } else {
      const check = validateVideoFile(file);
      if (!check.ok) {
        setActionError(check.error);
        return;
      }
      const dur = await probeVideoDuration(file).catch(() => 15);
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setActionError(`Vidéo trop longue (${dur}s, max 5 min).`);
        return;
      }
    }
    setEspaceUploading(true);
    setEspaceUploadProgress(0);
    try {
      const source = kind === 'PHOTO' ? await compressPhotoForBillboard(file) : file;
      const uploadedUrl = await uploadBillboardMediaToStorage(source, {
        onProgress: (pct) => setEspaceUploadProgress(pct),
      });
      if (target === 'CREATE') {
        if (kind === 'PHOTO') setNewEspacePhotoUrl(uploadedUrl);
        else setNewEspaceVideoUrl(uploadedUrl);
      } else {
        setEditingEspacePost((prev) =>
          prev
            ? {
                ...prev,
                ...(kind === 'PHOTO' ? { photoDataUrl: uploadedUrl } : { videoUrl: uploadedUrl }),
              }
            : prev
        );
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Échec envoi média Espace NAYO.');
    } finally {
      setEspaceUploading(false);
      setEspaceUploadProgress(null);
    }
  };

  const handleSyncAllToFirebase = async () => {
    setLoadingSyncPreview(true);
    setActionError(null);
    try {
      const res = await api.adminGetFirebaseSyncPreview();
      if (!res?.ok || !res.preview) {
        throw new Error('Impossible de calculer l’aperçu de synchronisation Firebase.');
      }
      setFirebaseSyncPreview(res.preview);
    } catch (err) {
      notifyError(err, 'Impossible de préparer l’aperçu de synchronisation vers Firebase.');
    } finally {
      setLoadingSyncPreview(false);
    }
  };

  const handleCancelFirebaseSync = () => {
    setFirebaseSyncPreview(null);
  };

  const handleConfirmFirebaseSync = async () => {
    if (!data || !firebaseSyncPreview) return;
    setSyncingFirestore(true);
    setActionError(null);
    setActionNotice(null);
    try {
      // Étape 1 obligatoire Règle 17 : sauvegarde préalable automatique vérifiée
      const preBackup = await api.adminCreateVaultBackup('AVANT_SYNC_FIREBASE');
      if (!preBackup?.ok || !preBackup.backup?.verified) {
        throw new Error(
          'Sauvegarde préalable échouée : synchronisation vers Firebase annulée par sécurité.'
        );
      }

      // Étape 2 : écriture non destructive (merge) + comptage réel + relecture de vérification
      const report = await syncFullCatalogToFirestoreVerified({
        billboardAds: data.billboardAds,
        partners: data.partners || [],
        providers: data.providers,
        materials: data.materials,
        users: data.users,
        quotes: data.quotes,
        sosAlerts: data.sosAlerts,
        preSyncBackupFilename: preBackup.backup.filename,
        preSyncBackupVerified: true,
      });

      setFirebaseSyncReport(report);
      setFirebaseSyncPreview(null);

      if (report.ok) {
        await loadFirestoreAdminData(false);
        notifySuccess(report.summaryMessage);
        onDataChanged();
      } else {
        setActionError(
          `${report.summaryMessage}${report.errors[0] ? ` — ${report.errors[0]}` : ''}`
        );
      }
    } catch (err) {
      notifyError(
        err,
        tx(
          lang,
          'Synchronisation vers Firebase échouée.',
          'Libunga Firebase : synchronisation elongi te.',
          'Firebase sync failed.',
          'Hitilafu ya usawazishaji.'
        )
      );
    } finally {
      setSyncingFirestore(false);
    }
  };

  const handleVerifyClientMode = async () => {
    setVerifyingClient(true);
    setActionError(null);
    try {
      if (onEnterClientMode) {
        await onEnterClientMode({ tab: 'home' });
      } else {
        const report = await verifyClientModeFromServer();
        setClientVerifyReport(report);
        notifySuccess(
          tx(
            lang,
            `Vérification mode Client (${report.checkedAtHeure}) : ${report.ads.length} campagnes actives, ${report.partners.length} partenaires, ${report.products.length} produits, ${report.featuredExperts.length} experts vedettes, ${report.companies.length} entreprises.`,
            `Kotala mode Client (${report.checkedAtHeure}) : ${report.ads.length} pubs, ${report.partners.length} partenaires, ${report.products.length} biloko.`,
            `Client mode check (${report.checkedAtHeure}): ${report.ads.length} active campaigns, ${report.partners.length} partners, ${report.products.length} products.`,
            `Ukaguzi wa hali ya mteja (${report.checkedAtHeure}).`
          )
        );
      }
    } catch (err) {
      notifyError(
        err,
        tx(
          lang,
          'Impossible d’ouvrir l’aperçu en mode Client.',
          'Libunga na kofungola mode Client.',
          'Unable to open Client preview mode.',
          'Hitilafu ya kufungua hali ya Mteja.'
        )
      );
    } finally {
      setVerifyingClient(false);
    }
  };

  const handleQueryNayoReport = async (e?: React.FormEvent, customQ?: string) => {
    if (e) e.preventDefault();
    const q = (customQ ?? reportQuestion).trim();
    if (!q) return;
    setReportLoading(true);
    try {
      const res = await api.queryNayoDailyReport(q, lang);
      setDailyReport(res.report);
    } finally {
      setReportLoading(false);
    }
  };

  const handleMissingServiceDecision = async (missingId: string, approve: boolean) => {
    const deptId = selectedMissingDeptId[missingId] || data?.departments[0]?.id || 'dept-01';
    const res = await api.addMissingServiceFromReport({ missingId, approve, departmentId: deptId, lang });
    setDailyReport(res.report);
    setActionNotice(approve ? tx(lang, 'Service manquant ajouté au catalogue.', 'Mosala ebakisami na catalogue.', 'Missing service added to catalog.', 'Huduma imeongezwa.') : tx(lang, 'Demande ignorée.', 'Bosɛngi eboyami.', 'Request ignored.', 'Ombi limepuuzwa.'));
    loadOverview();
    onDataChanged();
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = broadcastInput.trim();
    if (!msg) return;
    await runLocked('admin-broadcast', async () => {
      setBroadcasting(true);
      setActionNotice(null);
      try {
        const srvRes = await api.adminCreateBroadcast(msg).catch(() => null);
        await saveBroadcastMessageOnline(msg).catch(() => null);
        const fsList = await fetchBroadcastsOnline().catch(() => [] as BroadcastMessageRecord[]);
        const merged = new Map<string, BroadcastMessageRecord>();
        for (const item of [...(srvRes?.broadcasts || []), ...fsList]) {
          if (item && item.message) merged.set(item.id, item);
        }
        setBroadcastsList(
          Array.from(merged.values()).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        );
        setBroadcastInput('');
        notifySuccess(tx(lang, 'Message diffusé à tout le monde (visible dans tous les comptes et sur Firebase) !', 'Sango etindami na bato nyonso (na ba comptes nyonso mpe Firebase) !', 'Message broadcast to everyone (visible in all accounts and Firebase)!', 'Ujumbe umetumwa kwa wote!'));
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur diffusion message.', 'Libunga na kotinda sango.', 'Error broadcasting message.', 'Hitilafu ya kutuma ujumbe.'));
      } finally {
        setBroadcasting(false);
      }
    });
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-settings', async () => {
      setSavingSettings(true);
      try {
        const res = await api.adminUpdateSiteSettings(settingsForm);
        setSettingsForm(res.siteSettings);
        await saveSiteSettingsOnline(res.siteSettings, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => {});
        await saveRuntimeConfigOnline(
          { version_site: APP_SITE_VERSION, temps_veille_secondes: DEFAULT_VEILLE_SECONDS },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => {});
        setActionNotice(
          tx(
            lang,
            'Paramètres du site enregistrés dans Firebase et appliqués partout !',
            'Mabongisi ya site ebombami na Firebase mpe esali bisika nyonso !',
            'Site settings saved to Firebase and applied everywhere!',
            'Mipangilio ya tovuti imehifadhiwa kwenye Firebase!'
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde paramètres.', 'Libunga na kobomba mabongisi.', 'Error saving settings.', 'Hitilafu ya kuhifadhi mipangilio.')
        );
      } finally {
        setSavingSettings(false);
      }
    });
  };

  const handleSaveAppSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-app-settings', async () => {
      setSavingAppSettings(true);
      try {
        const maxPriceFilter = Math.round(Number(maxPriceFilterInput));
        const tauxUSD = Math.round(Number(usdRateInput));
        const tauxEUR = Math.round(Number(eurRateInput));
        if (!Number.isFinite(maxPriceFilter) || maxPriceFilter <= 0) {
          throw new Error(
            tx(
              lang,
              'Veuillez saisir un montant max valide (en CDF) pour le bouton filtre.',
              'Koma motango ya solo (na CDF) mpo na bouton ya filtre.',
              'Please enter a valid maximum amount (in CDF) for the filter button.',
              'Tafadhali weka kiasi halali (kwa CDF) kwa kitufe cha kichujio.'
            )
          );
        }
        if (!Number.isFinite(tauxUSD) || tauxUSD <= 0 || !Number.isFinite(tauxEUR) || tauxEUR <= 0) {
          throw new Error(
            tx(
              lang,
              'Veuillez saisir des taux USD et EUR valides (> 0).',
              'Koma taux ya solo mpo na USD mpe EUR (> 0).',
              'Please enter valid USD and EUR rates (> 0).',
              'Tafadhali weka viwango halali vya USD na EUR (> 0).'
            )
          );
        }
        const saved = await saveAppSettingsDocOnline(
          { maxPriceFilter, tauxUSD, tauxEUR },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => ({ maxPriceFilter, tauxUSD, tauxEUR } as AppSettingsConfig));
        await api.adminUpdateExchangeRates(tauxUSD, tauxEUR).catch(() => {});
        onAppSettingsUpdated?.(saved);
        setActionNotice(
          tx(
            lang,
            `Enregistré : Moins de ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF !`,
            `Ebombami : Na nse ya ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF !`,
            `Saved: Under ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF!`,
            `Imehifadhiwa: Chini ya ${formatSpaced(saved.maxPriceFilter)} CDF · 1 $ = ${saved.tauxUSD} CDF · 1 € = ${saved.tauxEUR} CDF!`
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde paramètres filtre & taux.', 'Libunga na kobomba filtre mpe taux.', 'Error saving filter & exchange rates.', 'Hitilafu ya kuhifadhi kichujio na viwango.')
        );
      } finally {
        setSavingAppSettings(false);
      }
    });
  };

  const handleSaveLanguageSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (enabledLanguagesInput.length === 0) {
      setActionNotice(siteTr.admin_lang_min_one_error);
      return;
    }
    const safeDefault: SiteLanguage = enabledLanguagesInput.includes(defaultLanguageInput)
      ? defaultLanguageInput
      : enabledLanguagesInput[0];
    await runLocked('admin-save-lang-settings', async () => {
      setSavingLanguageSettings(true);
      try {
        const saved = await saveAppSettingsDocOnline(
          {
            defaultLanguage: safeDefault,
            enabledLanguages: enabledLanguagesInput,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        );
        syncAdminLanguageConfig(saved.defaultLanguage, saved.enabledLanguages);
        onAppSettingsUpdated?.(saved);
        notifySuccess(
          formatTranslation(siteTr.admin_lang_saved_notice, {
            def: (saved.defaultLanguage || safeDefault).toUpperCase(),
            list: (saved.enabledLanguages || enabledLanguagesInput).map((c) => c.toUpperCase()).join(', '),
          })
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur sauvegarde langues.', 'Libunga na kobomba nkota.', 'Error saving languages.', 'Hitilafu ya kuhifadhi lugha.'));
      } finally {
        setSavingLanguageSettings(false);
      }
    });
  };

  const handlePublishPriorityPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-priority-photo', async () => {
      setSavingPriorityPhoto(true);
      try {
        const saved = await saveAppSettingsDocOnline(
          {
            priorityPhotoUrl: priorityPhotoInput.trim(),
            priorityTitle: priorityTitleInput.trim(),
            priorityLink: priorityLinkInput.trim(),
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        );
        onAppSettingsUpdated?.(saved);
        notifySuccess(
          saved.priorityPhotoUrl
            ? tx(lang, `Photo Prioritaire publiée — reste active jusqu'à remplacement !`, `Photo ya Liboso ebimi — ekotikala tii okobongola yango !`, `Priority Photo published — stays active until replaced!`, `Picha Kuu imechapishwa!`)
            : tx(lang, `Photo Prioritaire réinitialisée.`, `Photo ya Liboso elongwami.`, `Priority Photo cleared.`, `Picha Kuu imeondolewa.`)
        );
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur publication Photo Prioritaire.', 'Libunga na kobimisa Photo ya Liboso.', 'Error publishing Priority Photo.', 'Hitilafu ya kuchapisha Picha Kuu.'));
      } finally {
        setSavingPriorityPhoto(false);
      }
    });
  };

  const handlePublishBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-publish-banner', async () => {
      setSavingBanner(true);
      try {
        const saved = await publishBannerOnline(
          {
            id: editingBannerId || undefined,
            title: bannerTitleInput,
            photoUrl: bannerPhotoInput,
            whatsappLink: bannerWhatsappInput,
            description: bannerDescInput,
            order: editingBannerId ? undefined : bannersList.length + 1,
            active: true,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        );
        setBannersList((prev) => {
          const idx = prev.findIndex((b) => b.id === saved.id);
          if (idx >= 0) return prev.map((b) => (b.id === saved.id ? saved : b));
          return [saved, ...prev];
        });
        setEditingBannerId(null);
        setBannerTitleInput('');
        setBannerPhotoInput('');
        setBannerWhatsappInput('');
        setBannerDescInput('');
        notifySuccess(tx(lang, `Panneau « ${saved.title} » publié !`, `Panneau « ${saved.title} » ebimi !`, `Billboard « ${saved.title} » published!`, `Bango « ${saved.title} » limechapishwa!`));
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur publication panneau publicitaire.', 'Libunga na kobimisa panneau pub.', 'Error publishing billboard panel.', 'Hitilafu ya kuchapisha bango.'));
      } finally {
        setSavingBanner(false);
      }
    });
  };

  const handleDeleteBanner = async (banner: BannerDocItem) => {
    await runLocked(`admin-del-banner-${banner.id}`, async () => {
      try {
        await deleteBannerOnline(banner.id).catch(() => null);
        setBannersList((prev) => prev.filter((b) => b.id !== banner.id));
        if (editingBannerId === banner.id) {
          setEditingBannerId(null);
          setBannerTitleInput('');
          setBannerPhotoInput('');
          setBannerWhatsappInput('');
          setBannerDescInput('');
        }
        notifySuccess(tx(lang, `Panneau « ${banner.title} » supprimé.`, `Panneau « ${banner.title} » elongwami.`, `Billboard « ${banner.title} » deleted.`, `Bango « ${banner.title} » limefutwa.`));
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur suppression panneau.', 'Libunga na kolongola panneau.', 'Error deleting panel.', 'Hitilafu ya kufuta bango.'));
      }
    });
  };

  const handlePublishSecCPartner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secCPartnerName.trim()) return;
    await runLocked('admin-publish-sec-c-partner', async () => {
      setSavingSecCPartner(true);
      try {
        const cleanName = secCPartnerName.trim();
        const waVal = secCPartnerWhatsapp.trim();
        const res = await api
          .adminCreatePartner({
            name: cleanName,
            whatsapp: waVal || undefined,
            url: waVal.startsWith('http') ? waVal : undefined,
            logoDataUrl: secCPartnerLogo.trim() || undefined,
          })
          .catch(() => null);
        const partnerObj: PartnerItem = res?.partner || {
          id: `partner_${Date.now()}`,
          name: cleanName,
          whatsapp: waVal || undefined,
          whatsappUrl: waVal.startsWith('http') ? waVal : undefined,
          logoDataUrl: secCPartnerLogo.trim() || undefined,
          active: true,
          status: 'ACTIF',
          order: partnersFirestoreList.length + 1,
          createdAt: new Date().toISOString(),
        };
        await publishPartnerOnline(partnerObj, { requireGoogleAuth: isFirebaseAdminSignedIn() }).catch(() => null);
        setPartnersFirestoreList((prev) => [partnerObj, ...prev.filter((p) => p.id !== partnerObj.id)]);
        setSecCPartnerName('');
        setSecCPartnerLogo('');
        setSecCPartnerWhatsapp('');
        notifySuccess(tx(lang, `Partenaire « ${partnerObj.name} » publié !`, `Moninga « ${partnerObj.name} » abimi !`, `Partner « ${partnerObj.name} » published!`, `Mshirika « ${partnerObj.name} » amechapishwa!`));
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur ajout partenaire.', 'Libunga na kobakisa moninga.', 'Error adding partner.', 'Hitilafu ya kuongeza mshirika.'));
      } finally {
        setSavingSecCPartner(false);
      }
    });
  };

  const handleDeleteSecCPartner = async (partner: PartnerItem) => {
    await runLocked(`admin-del-sec-c-partner-${partner.id}`, async () => {
      try {
        await api.adminDeletePartner(partner.id).catch(() => {});
        await deletePartnerOnline(partner.id).catch(() => null);
        setPartnersFirestoreList((prev) => prev.filter((p) => p.id !== partner.id));
        notifySuccess(tx(lang, `Partenaire « ${partner.name} » supprimé.`, `Moninga « ${partner.name} » elongwami.`, `Partner « ${partner.name} » deleted.`, `Mshirika « ${partner.name} » amefutwa.`));
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, tx(lang, 'Erreur suppression partenaire.', 'Libunga na kolongola moninga.', 'Error deleting partner.', 'Hitilafu ya kufuta mshirika.'));
      }
    });
  };

  const handleUpdateExchangeRates = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-rates', async () => {
      setSavingRates(true);
      try {
        const tauxUSD = Math.round(Number(usdRateInput));
        const tauxEUR = Math.round(Number(eurRateInput));
        const maxPriceFilter = Math.round(Number(maxPriceFilterInput)) || DEFAULT_MAX_PRICE_FILTER;
        await api.adminUpdateExchangeRates(tauxUSD, tauxEUR).catch(() => null);
        const saved = await saveAppSettingsDocOnline(
          { maxPriceFilter, tauxUSD, tauxEUR },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => ({ maxPriceFilter, tauxUSD, tauxEUR } as AppSettingsConfig));
        onAppSettingsUpdated?.(saved);
        setActionNotice(tx(lang, 'Taux de change enregistrés !', 'Taux ya mbongo ebombami !', 'Exchange rates saved!', 'Viwango vya kubadilisha fedha vimehifadhiwa!'));
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde taux.', 'Libunga na kobomba taux.', 'Error saving rates.', 'Hitilafu ya kuhifadhi viwango.')
        );
      } finally {
        setSavingRates(false);
      }
    });
  };

  const handleSavePricingAndRates = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-pricing-rates', async () => {
      setSavingPricingRates(true);
      setActionNotice(null);
      try {
        const cleanMatrix = sanitizeCategoryPricing(categoryPricingState);
        const priceExpertCdf = cleanMatrix.EXPERT.C;
        const priceVendeurCdf = cleanMatrix.VENDEUR.C;
        const priceFournisseurCdf = cleanMatrix.FOURNISSEUR.C;
        const priceEntrepriseCdf = cleanMatrix.ENTREPRISE.C;
        const tauxUSD = Math.max(100, Math.round(Number(usdRateInput) || 2300));
        const tauxEUR = Math.max(100, Math.round(Number(eurRateInput) || 2650));
        const activeMpesa = paymentNumbersList.find((n) => n.operator === 'M-Pesa' && n.enabled && n.phone.trim());
        const mpesaNumber = activeMpesa?.phone.trim() || mpesaNumberInput.trim() || '+243 82 13 38 794';
        const mpesaName = activeMpesa?.acceptedName.trim() || mpesaNameInput.trim() || 'GADI EZRA';
        const freeUntilJanuary = globalMsgEnabledInput;
        const maxPriceFilter = Math.round(Number(maxPriceFilterInput)) || DEFAULT_MAX_PRICE_FILTER;

        await api
          .adminUpdatePricingAndRates({
            categoryPricing: cleanMatrix,
            priceExpertCdf,
            priceVendeurCdf,
            priceFournisseurCdf,
            priceEntrepriseCdf,
            mpesaNumber,
            mpesaName,
            freeUntilJanuary,
            usdToCdf: tauxUSD,
            eurToCdf: tauxEUR,
          })
          .catch(() => {});

        await savePricingRatesOnline(
          {
            categoryPricing: cleanMatrix,
            usdToCdf: tauxUSD,
            eurToCdf: tauxEUR,
            freeUntilJanuary,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => null);

        await saveGlobalMessageOnline(
          {
            title: globalMsgTitleInput.trim() || "Période gratuite jusqu'en Janvier",
            subtitle: globalMsgSubtitleInput.trim() || "Inscription gratuite - Abonnement payant à partir de Janvier",
            enabled: globalMsgEnabledInput,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => null);

        const saved = await saveAppSettingsDocOnline(
          {
            maxPriceFilter,
            tauxUSD,
            tauxEUR,
            priceExpertCdf,
            priceVendeurCdf,
            priceFournisseurCdf,
            priceEntrepriseCdf,
            mpesaNumber,
            mpesaName,
            freeUntilJanuary,
          },
          { requireGoogleAuth: isFirebaseAdminSignedIn() }
        ).catch(() => ({
          maxPriceFilter,
          tauxUSD,
          tauxEUR,
          priceExpertCdf,
          priceVendeurCdf,
          priceFournisseurCdf,
          priceEntrepriseCdf,
          mpesaNumber,
          mpesaName,
          freeUntilJanuary,
        } as AppSettingsConfig));
        onAppSettingsUpdated?.({
          ...saved,
          categoryPricing: cleanMatrix,
          paymentNumbers: paymentNumbersList,
        });
        notifySuccess(
          tx(
            lang,
            `[ PRIX + TAUX ] enregistrés (12 tarifs A/B/C + 1$=${tauxUSD} CDF · 1€=${tauxEUR} CDF) !`,
            `[ PRIX + TAUX ] ebombami (1$=${tauxUSD} CDF · 1€=${tauxEUR} CDF) !`,
            `[ PRICES + RATES ] saved (12 plans + $1=${tauxUSD} CDF · €1=${tauxEUR} CDF)!`
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(
          err,
          tx(lang, 'Erreur sauvegarde PRIX + TAUX.', 'Libunga na kobomba PRIX + TAUX.', 'Error saving PRICES + RATES.')
        );
      } finally {
        setSavingPricingRates(false);
      }
    });
  };

  const handleSavePaymentNumbers = async (nextList?: PaymentNumberEntry[]) => {
    const listToSave = sanitizePaymentNumbers(nextList ?? paymentNumbersList);
    await runLocked('admin-save-pay-numbers', async () => {
      setSavingPaymentNumbers(true);
      setActionNotice(null);
      try {
        await api.adminUpdatePaymentNumbers(listToSave).catch(() => {});
        const saved = await savePaymentNumbersOnline(listToSave, {
          requireGoogleAuth: isFirebaseAdminSignedIn(),
        }).catch(() => listToSave);
        setPaymentNumbersList(saved);
        notifySuccess(
          tx(
            lang,
            `Numéros de paiement mis à jour (${saved.filter((n) => n.enabled && n.phone).length} actifs) !`,
            `Ba nimero ya lifuti ebongisami !`,
            `Official payment numbers updated!`
          )
        );
        loadOverview();
        onDataChanged();
      } catch (err) {
        notifyError(err, 'Erreur sauvegarde des numéros de paiement.');
      } finally {
        setSavingPaymentNumbers(false);
      }
    });
  };

  const handleSaveAdZonePricing = async (e: React.FormEvent) => {
    e.preventDefault();
    await runLocked('admin-save-pub-zone-pricing', async () => {
      setSavingAdZonePricing(true);
      setActionNotice(null);
      try {
        const pProv = Math.max(0, Math.round(Number(adZonePricing.priceProvinceCdf || adZonePricing.provinceCdf) || 0));
        const pPays = Math.max(0, Math.round(Number(adZonePricing.pricePaysCdf || adZonePricing.paysCdf) || 0));
        const pInt = Math.max(0, Math.round(Number(adZonePricing.priceInternationalCdf || adZonePricing.internationalCdf) || 0));
        const cleanPayload: BillboardZonePricing = {
          provinceCdf: pProv,
          paysCdf: pPays,
          internationalCdf: pInt,
          priceProvinceCdf: pProv,
          pricePaysCdf: pPays,
          priceInternationalCdf: pInt,
          updatedAt: new Date().toISOString(),
          updatedAtIso: new Date().toISOString(),
        };
        await api.adminUpdatePubPricing(cleanPayload).catch(() => null);
        const saved = await savePubZonePricingOnline(cleanPayload, {
          requireGoogleAuth: isFirebaseAdminSignedIn(),
        }).catch(() => cleanPayload);
        setAdZonePricing(saved);
        notifySuccess(
          `Tarifs Panneau Publicitaire sauvegardés (Province: ${formatSpaced(saved.priceProvinceCdf ?? 0)} CDF | Pays: ${formatSpaced(saved.pricePaysCdf ?? 0)} CDF | International: ${formatSpaced(saved.priceInternationalCdf ?? 0)} CDF).`
        );
        loadOverview(true);
        onDataChanged();
      } catch (err) {
        notifyError(err, 'Erreur sauvegarde prix Panneau Publicitaire.');
      } finally {
        setSavingAdZonePricing(false);
      }
    });
  };

  const handleEnterClientModeClick = async (options?: { tab?: 'home' | 'experts' | 'market'; openStandby?: boolean }) => {
    if (!onEnterClientMode || enteringClientMode) return;
    setEnteringClientMode(true);
    try {
      await onEnterClientMode(options || { tab: 'market' });
    } finally {
      setEnteringClientMode(false);
    }
  };

  const handleAddPaymentNumber = async () => {
    if (!newOpPhone.trim() || !newOpAccountName.trim()) {
      setActionNotice(
        tx(
          lang,
          'Veuillez saisir le numéro et le nom accepté.',
          'Koma nimero mpe kombo ya solo.',
          'Please enter the phone number and accepted account name.'
        )
      );
      return;
    }
    const defaultLabel =
      newOpName === 'M-Pesa' ? 'Vodacom M-Pesa' : newOpName === 'Orange Money' ? 'Orange Money' : 'Airtel Money';
    const nextEntry: PaymentNumberEntry = {
      id: `paynum-${Date.now()}`,
      operator: newOpName,
      label: defaultLabel,
      phone: newOpPhone.trim(),
      acceptedName: newOpAccountName.trim(),
      enabled: true,
      order: paymentNumbersList.length + 1,
    };
    const nextList = [...paymentNumbersList, nextEntry];
    setPaymentNumbersList(nextList);
    setNewOpPhone('');
    setNewOpAccountName('');
    await handleSavePaymentNumbers(nextList);
  };

  const downloadInvoiceHtml = (inv: InvoiceRecord) => {
    const html = buildOfficialInvoiceHtml(inv, settingsForm);
    downloadHtmlDocument(html, `${inv.invoiceNumber}.html`);
  };

  const invoiceTotals = useMemo(() => {
    const now = Date.now();
    const todayKey = new Date().toISOString().slice(0, 10);
    const weekAgo = now - 7 * 86400000;
    const monthPrefix = todayKey.slice(0, 7);
    let todayCdf = 0;
    let weekCdf = 0;
    let monthCdf = 0;
    let allCdf = 0;
    for (const inv of data?.invoices || []) {
      if (inv.archived) continue;
      allCdf += inv.amountCdf;
      if (inv.createdAt.slice(0, 10) === todayKey) todayCdf += inv.amountCdf;
      if (Date.parse(inv.createdAt) >= weekAgo) weekCdf += inv.amountCdf;
      if (inv.createdAt.slice(0, 7) === monthPrefix) monthCdf += inv.amountCdf;
    }
    return { todayCdf, weekCdf, monthCdf, allCdf };
  }, [data?.invoices]);

  const effectiveVisitorStats: VisitorStats = useMemo(() => {
    const serverVisitorRaw = (
      data as unknown as { visitorStats?: { total: number; dailyLog: Record<string, number> } } | null
    )?.visitorStats;
    const serverVisitorStats = computeVisitorAggregates(
      serverVisitorRaw?.total || 0,
      serverVisitorRaw?.dailyLog || {}
    );
    if (visitorStats && visitorStats.total >= serverVisitorStats.total && visitorStats.dailyLog.length >= serverVisitorStats.dailyLog.length) {
      return visitorStats;
    }
    if (serverVisitorStats.total > 0 || serverVisitorStats.dailyLog.length > 0) {
      return serverVisitorStats;
    }
    return visitorStats || serverVisitorStats;
  }, [visitorStats, data]);

  const filteredQuotes = (data?.quotes || []).filter(
    (q) =>
      (showArchivedQuotes ? true : !q.archived) &&
      matchesSearch([q.quoteNumber, q.clientName, q.clientMatricule, q.providerName, q.providerMatricule, q.service])
  );

  const filteredInvoices = (data?.invoices || []).filter(
    (inv) =>
      (showArchivedInvoices ? true : !inv.archived) &&
      matchesSearch([inv.invoiceNumber, inv.clientName, inv.clientMatricule, inv.providerName, inv.service])
  );

  const filteredConversations = (data?.conversations || []).filter((c) => {
    if (convFilter === 'suspect' && !c.hasSuspectWords) return false;
    if (convFilter === 'reported' && !c.reported) return false;
    return matchesSearch([c.clientName, c.clientMatricule, c.partnerName, c.partnerMatricule, c.subject]);
  });

  const maxDailyReg = Math.max(1, ...(data?.dailySeries || []).map((d) => d.inscriptions));
  const maxDailyQuotes = Math.max(1, ...(data?.dailySeries || []).map((d) => d.quotes));
  const maxDailyVisitors = Math.max(1, ...effectiveVisitorStats.last7Days.map((d) => d.count));

  const openSosCount = (data?.sosAlerts || []).filter((s) => s.status !== 'RÉSOLU').length;
  const stats = data?.stats;

  const reportWhatsappSummary = dailyReport && stats
    ? lang === 'en'
      ? `NAYOPRO Daily Report (${dailyReport.dateLabel}):\n- Clients helped: ${dailyReport.summaryCounts.clientsHelped}\n- Quotes accepted: ${dailyReport.summaryCounts.quotesAccepted}\n- Missing services: ${dailyReport.summaryCounts.missingServicesCount}\n- Open SOS: ${openSosCount}\n- Total revenue: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
      : lang === 'ln'
        ? `Lapolo ya Mokolo NAYOPRO (${dailyReport.dateLabel}) :\n- Clients basungami : ${dailyReport.summaryCounts.clientsHelped}\n- Devis endimami : ${dailyReport.summaryCounts.quotesAccepted}\n- Misala ezangi : ${dailyReport.summaryCounts.missingServicesCount}\n- SOS efungwami : ${openSosCount}\n- Mbongo ekoti : ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
        : lang === 'sw'
          ? `Ripoti ya Kila Siku NAYOPRO (${dailyReport.dateLabel}):\n- Wateja waliosaidiwa: ${dailyReport.summaryCounts.clientsHelped}\n- Makisio yaliyokubaliwa: ${dailyReport.summaryCounts.quotesAccepted}\n- Huduma zisizopo: ${dailyReport.summaryCounts.missingServicesCount}\n- SOS wazi: ${openSosCount}\n- Jumla ya mapato: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
          : lang === 'pt'
            ? `Relatório Diário NAYOPRO (${dailyReport.dateLabel}):\n- Clientes ajudados: ${dailyReport.summaryCounts.clientsHelped}\n- Orçamentos aceites: ${dailyReport.summaryCounts.quotesAccepted}\n- Serviços em falta: ${dailyReport.summaryCounts.missingServicesCount}\n- SOS abertos: ${openSosCount}\n- Receita total: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
            : lang === 'es'
              ? `Informe Diario NAYOPRO (${dailyReport.dateLabel}):\n- Clientes ayudados: ${dailyReport.summaryCounts.clientsHelped}\n- Presupuestos aceptados: ${dailyReport.summaryCounts.quotesAccepted}\n- Servicios faltantes: ${dailyReport.summaryCounts.missingServicesCount}\n- SOS abiertos: ${openSosCount}\n- Ingresos totales: ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
              : `Rapport Quotidien NAYOPRO (${dailyReport.dateLabel}) :\n- Clients aidés : ${dailyReport.summaryCounts.clientsHelped}\n- Devis acceptés : ${dailyReport.summaryCounts.quotesAccepted}\n- Services manquants : ${dailyReport.summaryCounts.missingServicesCount}\n- SOS ouverts : ${openSosCount}\n- Revenus totaux : ${formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF')}`
    : '';

  return {
    visitorStats,
    setVisitorStats,
    broadcastInput,
    setBroadcastInput,
    broadcasting,
    broadcastsList,
    setBroadcastsList,
    cielOuvertSchedule,
    setCielOuvertSchedule,
    togglingCielOuvert,
    handleToggleCielOuvertMaster,
    showArchivedQuotes,
    setShowArchivedQuotes,
    quoteDetailModal,
    setQuoteDetailModal,
    quotePhotosModal,
    setQuotePhotosModal,
    quoteCallPairModal,
    setQuoteCallPairModal,
    showCreateQuote,
    setShowCreateQuote,
    newQuoteClientId,
    setNewQuoteClientId,
    newQuoteProviderId,
    setNewQuoteProviderId,
    newQuoteService,
    setNewQuoteService,
    newQuoteAmount,
    setNewQuoteAmount,
    newQuoteDesc,
    setNewQuoteDesc,
    showArchivedInvoices,
    setShowArchivedInvoices,
    showInvoiceTemplateEditor,
    setShowInvoiceTemplateEditor,
    invoicePdfModal,
    setInvoicePdfModal,
    showCreateInvoice,
    setShowCreateInvoice,
    newInvClientId,
    setNewInvClientId,
    newInvProviderId,
    setNewInvProviderId,
    newInvService,
    setNewInvService,
    newInvQty,
    setNewInvQty,
    newInvAmount,
    setNewInvAmount,
    newInvMode,
    setNewInvMode,
    proofModalProvider,
    setProofModalProvider,
    orderStatusFilter,
    setOrderStatusFilter,
    orderDetailModal,
    setOrderDetailModal,
    newMachName,
    setNewMachName,
    newMachCategory,
    setNewMachCategory,
    newMachDayPrice,
    setNewMachDayPrice,
    newMachHourPrice,
    setNewMachHourPrice,
    newMachProvince,
    setNewMachProvince,
    newMachCommune,
    setNewMachCommune,
    newMachOperator,
    setNewMachOperator,
    newMachDesc,
    setNewMachDesc,
    newMachPhoto,
    setNewMachPhoto,
    creatingMach,
    rentTargetMach,
    setRentTargetMach,
    rentStartDate,
    setRentStartDate,
    rentEndDate,
    setRentEndDate,
    rentClientName,
    setRentClientName,
    rentClientPhone,
    setRentClientPhone,
    rentProvince,
    setRentProvince,
    rentCommune,
    setRentCommune,
    rentNotes,
    setRentNotes,
    rentError,
    setRentError,
    rentBusy,
    calendarMach,
    setCalendarMach,
    newPartnerName,
    setNewPartnerName,
    newPartnerSubtitle,
    setNewPartnerSubtitle,
    newPartnerWhatsapp,
    setNewPartnerWhatsapp,
    newPartnerUrl,
    setNewPartnerUrl,
    newPartnerStart,
    setNewPartnerStart,
    newPartnerEnd,
    setNewPartnerEnd,
    newPartnerPlan,
    setNewPartnerPlan,
    newPartnerPriceCdf,
    setNewPartnerPriceCdf,
    newPartnerLogo,
    setNewPartnerLogo,
    savingPartner,
    editingPartner,
    setEditingPartner,
    replacePartnerTarget,
    setReplacePartnerTarget,
    replaceName,
    setReplaceName,
    replaceSubtitle,
    setReplaceSubtitle,
    replaceWhatsapp,
    setReplaceWhatsapp,
    replaceUrl,
    setReplaceUrl,
    replaceStart,
    setReplaceStart,
    replaceEnd,
    setReplaceEnd,
    replaceLogo,
    setReplaceLogo,
    problemFilter,
    setProblemFilter,
    problemAssignSelections,
    setProblemAssignSelections,
    problemZoomPhoto,
    setProblemZoomPhoto,
    posterCanvasRef,
    posterTemplate,
    setPosterTemplate,
    posterFormat,
    setPosterFormat,
    posterTitle,
    setPosterTitle,
    posterSubtitle,
    setPosterSubtitle,
    posterPriceLabel,
    setPosterPriceLabel,
    posterWhatsapp,
    setPosterWhatsapp,
    posterMatricule,
    setPosterMatricule,
    posterPhotoDataUrl,
    setPosterPhotoDataUrl,
    posterPreviewUrl,
    posterBusy,
    catalogTab,
    setCatalogTab,
    newDeptName,
    setNewDeptName,
    newDeptDesc,
    setNewDeptDesc,
    newDeptServices,
    setNewDeptServices,
    newDeptPrice,
    setNewDeptPrice,
    newDeptProvince,
    setNewDeptProvince,
    newDeptCommune,
    setNewDeptCommune,
    newDeptPhoto,
    setNewDeptPhoto,
    newDeptPriority,
    setNewDeptPriority,
    editingDept,
    setEditingDept,
    serviceDeptTargetId,
    setServiceDeptTargetId,
    newServiceInput,
    setNewServiceInput,
    newMatName,
    setNewMatName,
    newMatPrice,
    setNewMatPrice,
    newMatUnit,
    setNewMatUnit,
    newMatSupplier,
    setNewMatSupplier,
    newMatPhone,
    setNewMatPhone,
    newMatProvince,
    setNewMatProvince,
    newMatCommune,
    setNewMatCommune,
    newMatCategory,
    setNewMatCategory,
    newMatDesc,
    setNewMatDesc,
    newMatPhoto,
    setNewMatPhoto,
    newMatVideo,
    setNewMatVideo,
    matUploading,
    matUploadProgress,
    matUploadLabel,
    editingMat,
    setEditingMat,
    espaceReplyDrafts,
    setEspaceReplyDrafts,
    espaceDetailModal,
    setEspaceDetailModal,
    newEspaceOpen,
    setNewEspaceOpen,
    newEspaceType,
    setNewEspaceType,
    newEspaceTitle,
    setNewEspaceTitle,
    newEspaceDesc,
    setNewEspaceDesc,
    newEspaceProvince,
    setNewEspaceProvince,
    newEspaceCommune,
    setNewEspaceCommune,
    newEspacePriceCdf,
    setNewEspacePriceCdf,
    newEspacePhotoUrl,
    setNewEspacePhotoUrl,
    newEspaceVideoUrl,
    setNewEspaceVideoUrl,
    espaceUploading,
    espaceUploadProgress,
    editingEspacePost,
    setEditingEspacePost,
    convFilter,
    setConvFilter,
    conversationModal,
    setConversationModal,
    sosMapModal,
    setSosMapModal,
    runningCleanup,
    setRunningCleanup,
    downloadingTrace,
    setDownloadingTrace,
    dailyReport,
    setDailyReport,
    reportQuestion,
    setReportQuestion,
    reportQuestionCustomRef,
    reportLoading,
    selectedMissingDeptId,
    setSelectedMissingDeptId,
    settingsForm,
    setSettingsForm,
    savingSettings,
    maxPriceFilterInput,
    setMaxPriceFilterInput,
    usdRateInput,
    setUsdRateInput,
    eurRateInput,
    setEurRateInput,
    savingRates,
    savingAppSettings,
    priceExpertInput,
    setPriceExpertInput,
    priceVendeurInput,
    setPriceVendeurInput,
    priceFournisseurInput,
    setPriceFournisseurInput,
    priceEntrepriseInput,
    setPriceEntrepriseInput,
    mpesaNumberInput,
    setMpesaNumberInput,
    mpesaNameInput,
    setMpesaNameInput,
    globalMsgTitleInput,
    setGlobalMsgTitleInput,
    globalMsgSubtitleInput,
    setGlobalMsgSubtitleInput,
    globalMsgEnabledInput,
    setGlobalMsgEnabledInput,
    savingPricingRates,
    countrySearchQuery,
    setCountrySearchQuery,
    countryFilterStatus,
    setCountryFilterStatus,
    savingBlockedCountries,
    setSavingBlockedCountries,
    updatingCountryCode,
    setUpdatingCountryCode,
    defaultLanguageInput,
    setDefaultLanguageInput,
    enabledLanguagesInput,
    setEnabledLanguagesInput,
    savingLanguageSettings,
    categoryPricingState,
    setCategoryPricingState,
    adZonePricing,
    setAdZonePricing,
    savingAdZonePricing,
    enteringClientMode,
    paymentNumbersList,
    setPaymentNumbersList,
    newOpName,
    setNewOpName,
    newOpPhone,
    setNewOpPhone,
    newOpAccountName,
    setNewOpAccountName,
    savingPaymentNumbers,
    priorityPhotoInput,
    setPriorityPhotoInput,
    priorityTitleInput,
    setPriorityTitleInput,
    priorityLinkInput,
    setPriorityLinkInput,
    savingPriorityPhoto,
    bannersList,
    setBannersList,
    editingBannerId,
    setEditingBannerId,
    bannerTitleInput,
    setBannerTitleInput,
    bannerPhotoInput,
    setBannerPhotoInput,
    bannerWhatsappInput,
    setBannerWhatsappInput,
    bannerDescInput,
    setBannerDescInput,
    savingBanner,
    partnersFirestoreList,
    setPartnersFirestoreList,
    secCPartnerName,
    setSecCPartnerName,
    secCPartnerLogo,
    setSecCPartnerLogo,
    secCPartnerWhatsapp,
    setSecCPartnerWhatsapp,
    savingSecCPartner,
    credCurrentPass,
    setCredCurrentPass,
    credNewWhatsapp,
    setCredNewWhatsapp,
    credNewPass,
    setCredNewPass,
    savingCreds,
    syncingFirestore,
    verifyingClient,
    clientVerifyReport,
    setClientVerifyReport,
    firestoreSosAlerts,
    setFirestoreSosAlerts,
    firestoreCandidats,
    setFirestoreCandidats,
    firestoreDemandes,
    setFirestoreDemandes,
    loadingFirestoreAdmin,
    setLoadingFirestoreAdmin,
    handleCreatePartnerSubmit,
    handleUpdatePartnerSubmit,
    handleTogglePartnerPause,
    handleReplacePartnerSubmit,
    handleDeletePartner,
    handleProblemRequestAction,
    handleConvertQuoteToInvoice,
    handleUpdateMaterialOrderStatus,
    handleCreateMachinery,
    handleRentMachinerySubmit,
    handleReturnRental,
    handleDownloadPosterPng,
    handleSavePoster,
    handleSaveCredentialsSubmit,
    handleCreateQuoteSubmit,
    handleCreateInvoiceSubmit,
    handleAddDept,
    handleSaveEditDept,
    handleAddServiceToDept,
    handleRemoveServiceFromDept,
    handleUploadMaterialMedia,
    handleCreateMaterialSubmit,
    handleSaveEditMaterial,
    handleDeleteMaterial,
    handleCreateEspaceAdmin,
    handleSaveEditEspace,
    handleEspaceMediaUpload,
    handleSyncAllToFirebase,
    handleConfirmFirebaseSync,
    handleCancelFirebaseSync,
    firebaseSyncPreview,
    loadingSyncPreview,
    firebaseSyncReport,
    setFirebaseSyncReport,
    handleVerifyClientMode,
    handleQueryNayoReport,
    handleMissingServiceDecision,
    handleSendBroadcast,
    handleSaveSettings,
    handleSaveAppSettings,
    handleSaveLanguageSettings,
    handlePublishPriorityPhoto,
    handlePublishBanner,
    handleDeleteBanner,
    handlePublishSecCPartner,
    handleDeleteSecCPartner,
    handleUpdateExchangeRates,
    handleSavePricingAndRates,
    handleSavePaymentNumbers,
    handleSaveAdZonePricing,
    handleEnterClientModeClick,
    handleAddPaymentNumber,
    downloadInvoiceHtml,
    invoiceTotals,
    effectiveVisitorStats,
    filteredQuotes,
    filteredInvoices,
    filteredConversations,
    maxDailyReg,
    maxDailyQuotes,
    maxDailyVisitors,
    reportWhatsappSummary,
  };
}

export type AdminOpsCatalogController = ReturnType<typeof useAdminOpsCatalog>;
export type AdminSecurityBossController = ReturnType<typeof import('./useAdminSecurityBoss.ts').useAdminSecurityBoss>;
export type AdminMembersController = ReturnType<typeof import('./useAdminMembers.ts').useAdminMembers>;
export type AdminAdsController = ReturnType<typeof import('./useAdminAds.ts').useAdminAds>;
