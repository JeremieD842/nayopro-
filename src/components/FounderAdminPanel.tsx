import React, { useEffect, useMemo, useRef, useState } from 'react';
import { validateStrictPhone } from '../../shared/phoneValidation.ts';
import {
  AlertTriangle,
  Ban,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Crown,
  DollarSign,
  Edit3,
  Eraser,
  Eye,
  FileCheck2,
  Home,
  Megaphone,
  MessageCircle,
  Moon,
  Package,
  Plus,
  Power,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sliders,
  Sparkles,
  Store,
  Trash2,
  Truck,
  Upload,
  User,
  UserCheck,
  UserPlus,
  Users,
  Video,
  Wallet,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES } from '../data/kinshasaData.ts';
import { useCountryLanguage } from '../lib/countryLanguageContext.tsx';
import type {
  BillboardAd,
  CielOuvertScheduleConfig,
  CvItem,
  ExpertProfile,
  MaterialItem,
  MaterialOrder,
  UserAccount,
} from '../types.ts';
import { api, getAuthToken } from '../lib/api.ts';
import {
  broadcastCielOuvertSchedule,
  formatKinshasaClockTime,
  subscribeCielOuvertOnline,
} from '../lib/cielOuvertSync.ts';
import {
  formatR32SuccessMessage,
  subscribeR32MaintenanceStandbyOnline,
  subscribeR32SloganOnline,
} from '../lib/r32SettingsSync.ts';
import { formatPubDate, formatWhatsappDisplay, buildCardWhatsappUrl, hasCardPhone } from '../lib/cardFormat.ts';
import { formatSpaced } from '../lib/currency.tsx';
import { AdminStaffAndBossPanel } from './AdminStaffAndBossPanel.tsx';
import { BossCielOuvertEditor } from './BossCielOuvertEditor.tsx';
import { AdminCielOuvertPendingPaymentsPanel } from './admin/AdminCielOuvertPendingPaymentsPanel.tsx';
import { ADMIN_FOUNDER_EMAIL, ensureAdminFirebaseSession, firebaseAuth } from '../lib/firebase.ts';
import {
  deleteBillboardAdOnline,
  deleteCvOnline,
  deleteMaterialOnline,
  deleteProviderOnline,
  deleteUserCompletelyOnline,
  fetchOnlineBillboardAds,
  publishBillboardAdOnline,
  publishCvOnline,
  publishExpertDirectOnline,
  publishMaterialOnline,
  publishProviderAndSubscriberOnline,
  subscribeAllExpertsOnline,
  subscribeAllProduitsMarcheOnline,
  subscribeCvsPaginated,
  updateBillboardAdOnline,
  uploadBillboardMediaToStorage,
} from '../lib/firestoreSync.ts';
import {
  BILLBOARD_FILE_INPUT_ACCEPT,
  DEFAULT_NAYO_AD_IMAGE,
  MAX_VIDEO_DURATION_SECONDS,
  PHOTO_ONLY_INPUT_ACCEPT,
  validatePhotoFile,
  validateVideoFile,
} from '../lib/mediaUpload.ts';
import {
  getAdExactViews,
  getAdExactVoirClicks,
  getAdExactWhatsappClicks,
  isVideoBillboardAd,
} from '../lib/pubViews.ts';
import {
  type KycSubmission,
  type PaymentCapture,
  type VendorDebt,
  type NayoClaim,
  type CielOuvertSessionState,
  type CielOuvertVendorRecord,
  type GlobalAdminControls,
  type AdminAccountRoleType,
  type AdminRegisteredAccount,
  type AdminOrderRecord,
  type NayoTvAdminConfig,
  getKycSubmissions,
  activateVendorKycWallet,
  rejectVendorKycDossier,
  upsertKycSubmission,
  deleteKycSubmission,
  cancelKycSubmission,
  getPaymentCaptures,
  validatePaymentCapture,
  rejectPaymentCapture,
  upsertPaymentCapture,
  deletePaymentCapture,
  cancelPaymentCapture,
  getVendorDebts,
  sendDebt3hReminder,
  clearDebtAndUnblock,
  toggleVendorDebtBlock,
  upsertVendorDebt,
  deleteVendorDebt,
  cancelVendorDebt,
  getNayoClaims,
  sendCentreSummons,
  resolveClaimAtCentre,
  applyPermanentBanToClaim,
  upsertNayoClaim,
  deleteNayoClaim,
  cancelNayoClaim,
  getCielOuvertSessionState,
  getCielOuvertVendors,
  upsertCielOuvertVendor,
  deleteCielOuvertVendor,
  cancelCielOuvertVendor,
  getGlobalAdminControls,
  saveGlobalAdminControls,
  DEFAULT_OFFICIAL_SLOGAN,
  getCustomSlogan,
  saveCustomSlogan,
  getAdminRegisteredAccounts,
  upsertAdminRegisteredAccount,
  deleteAdminRegisteredAccount,
  cancelAdminRegisteredAccount,
  generateMatriculeForRole,
  getAdminOrders,
  upsertAdminOrder,
  deleteAdminOrder,
  cancelAdminOrder,
  getNayoTvConfig,
  saveNayoTvConfig,
} from '../lib/adminLiveBridge.ts';

export type AdminEmbeddedSitePage =
  | 'home'
  | 'experts'
  | 'market'
  | 'ciel-ouvert'
  | 'profile'
  | 'wallet';

interface FounderAdminPanelProps {
  ads: BillboardAd[];
  users?: UserAccount[];
  providers?: ExpertProfile[];
  materialOrders?: MaterialOrder[];
  onDeleteAd?: (ad: BillboardAd) => void | Promise<void>;
  onDataChanged?: () => void;
  onOpenSitePage?: (page: AdminEmbeddedSitePage) => void;
  onOpenStandbyTv?: () => void;
  externalOpenInscrireTick?: number;
  externalInscrireRole?: AdminAccountRoleType;
}

export type FounderSectionTab =
  | 'kyc'
  | 'captures'
  | 'debts'
  | 'claims'
  | 'ciel-ouvert'
  | 'super-controls'
  | 'experts'
  | 'clients'
  | 'sellers'
  | 'suppliers'
  | 'products'
  | 'orders'
  | 'videos'
  | 'pubs'
  | 'cvs'
  | 'staff-boss';

type EditorTarget =
  | { kind: 'kyc'; isNew?: boolean; data: KycSubmission }
  | { kind: 'capture'; isNew?: boolean; data: PaymentCapture }
  | { kind: 'debt'; isNew?: boolean; data: VendorDebt }
  | { kind: 'claim'; isNew?: boolean; data: NayoClaim }
  | { kind: 'co-vendor'; isNew?: boolean; data: CielOuvertVendorRecord }
  | { kind: 'account'; isNew?: boolean; roleLabel: AdminAccountRoleType; data: AdminRegisteredAccount }
  | { kind: 'expert'; isNew?: boolean; data: ExpertProfile }
  | { kind: 'product'; isNew?: boolean; data: MaterialItem }
  | { kind: 'order'; isNew?: boolean; data: AdminOrderRecord }
  | { kind: 'ad'; isNew?: boolean; data: BillboardAd }
  | { kind: 'cv'; isNew?: boolean; data: CvItem };

interface ViewModalPayload {
  title: string;
  subtitle?: string;
  imageUrl?: string;
  whatsapp?: string;
  fields: Array<{ label: string; value: string }>;
  onEdit?: () => void;
  onCancelItem?: () => void;
}

function formatExactDate(iso?: string | null): string {
  return formatPubDate(iso || undefined);
}

function getAdAuthorName(ad: BillboardAd): string {
  const isExt = ad.adType === 'externe' || ad.type === 'externe' || ad.transactionRef === 'EXTERNE-DIRECT';
  if (isExt) return ad.nomSociete || ad.providerName || 'Annonceur externe';
  if (ad.isFounderAd) return 'NAYOPRO';
  return ad.nomCompte || ad.providerName || 'NAYOPRO';
}

function getAdWhatsapp(ad: BillboardAd): string {
  return (ad.numeroWhatsapp || ad.whatsappLink || '').trim();
}

async function probeVideoDurationSec(file: File): Promise<number> {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return 0;
  }
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    const done = (dur: number) => {
      try {
        v.removeAttribute('src');
        v.load();
      } catch {}
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {}
      resolve(Number.isFinite(dur) ? dur : 0);
    };
    const timer = window.setTimeout(() => done(0), 5000);
    v.onloadedmetadata = () => {
      window.clearTimeout(timer);
      done(v.duration || 0);
    };
    v.onerror = () => {
      window.clearTimeout(timer);
      done(0);
    };
    v.src = objectUrl;
  });
}

const SECTION_SEARCH_META: Record<FounderSectionTab, { title: string; placeholder: string; addLabel: string }> = {
  kyc: {
    title: 'Loupe Point 1 — KYC & Wallets Officiels',
    placeholder: 'Taper nom, téléphone, entreprise, matricule...',
    addLabel: '+ Écrire / Ajouter KYC',
  },
  captures: {
    title: 'Loupe Point 2 — Paiements & Captures Mobile Money',
    placeholder: 'Taper nom client, téléphone, référence, opérateur...',
    addLabel: '+ Écrire / Ajouter Paiement',
  },
  debts: {
    title: 'Loupe Point 3 — Dettes 20% & Blocages 24h',
    placeholder: 'Taper nom vendeur, téléphone, matricule, facture...',
    addLabel: '+ Écrire / Ajouter Dette',
  },
  claims: {
    title: 'Loupe Point 4 — Réclamations & Centre NAYO PRO',
    placeholder: 'Taper client, vendeur, matricule, motif...',
    addLabel: '+ Écrire / Ajouter Réclamation',
  },
  'ciel-ouvert': {
    title: 'Loupe Point 5 — Marché Ciel Ouvert & Tables Live',
    placeholder: 'Taper nom vendeur, table, commune, WhatsApp...',
    addLabel: '+ Ajouter Vendeur / Table',
  },
  'super-controls': {
    title: 'Loupe Point 6 — Le Cœur (Tarifs, Taux, Messages)',
    placeholder: 'Filtrer un paramètre (Expert, Vendeur, Ciel Ouvert, USD, 20%...)...',
    addLabel: 'Réinitialiser valeurs',
  },
  experts: {
    title: 'Loupe Experts — Tous les Experts NAYO PRO',
    placeholder: 'Taper nom expert, téléphone, métier, commune...',
    addLabel: '+ Inscrire / Ajouter Expert',
  },
  clients: {
    title: 'Loupe Clients — Tous les Clients inscrits',
    placeholder: 'Taper nom client, téléphone, matricule, commune...',
    addLabel: '+ Inscrire / Ajouter Client',
  },
  sellers: {
    title: 'Loupe Vendeurs — Tous les Vendeurs & Boutiques',
    placeholder: 'Taper nom vendeur, entreprise, téléphone, matricule...',
    addLabel: '+ Inscrire / Ajouter Vendeur',
  },
  suppliers: {
    title: 'Loupe Fournisseurs — Tous les Fournisseurs & Dépôts',
    placeholder: 'Taper nom fournisseur, entreprise, téléphone, zone...',
    addLabel: '+ Inscrire / Ajouter Fournisseur',
  },
  products: {
    title: 'Loupe Produits — Tous les Produits du Marché',
    placeholder: 'Taper nom produit, vendeur, téléphone, ville...',
    addLabel: '+ Écrire / Ajouter Produit',
  },
  orders: {
    title: 'Loupe Commandes — Toutes les Commandes Clients',
    placeholder: 'Taper N° commande, client, vendeur, téléphone, produit...',
    addLabel: '+ Écrire / Ajouter Commande',
  },
  videos: {
    title: 'Loupe NAYO PRO TV & Vidéos — Chaîne & Veille',
    placeholder: 'Taper titre vidéo, entreprise, téléphone, texte TV...',
    addLabel: '+ Ajouter Vidéo / Pub TV',
  },
  pubs: {
    title: 'Loupe Publicités — Toutes les Campagnes Panneau',
    placeholder: 'Taper titre pub, société, téléphone, description...',
    addLabel: '+ Écrire / Ajouter Pub',
  },
  cvs: {
    title: 'Loupe CVs — Tous les Candidats & Postulants',
    placeholder: 'Taper nom candidat, métier, téléphone, ville...',
    addLabel: '+ Écrire / Ajouter CV',
  },
  'staff-boss': {
    title: 'Postes & Équipe NAYO PRO — 5 Postes & Validation Boss',
    placeholder: 'Rechercher un dossier, tâche ou membre d’équipe...',
    addLabel: '+ Créer un Ticket / Tâche',
  },
};

export const FounderAdminPanel: React.FC<FounderAdminPanelProps> = ({
  ads,
  users = [],
  providers = [],
  materialOrders = [],
  onDeleteAd,
  onDataChanged,
  onOpenSitePage,
  onOpenStandbyTv,
  externalOpenInscrireTick,
  externalInscrireRole,
}) => {
  const { customLanguages, addCustomLanguage, removeCustomLanguage } = useCountryLanguage();
  const [products, setProducts] = useState<MaterialItem[]>([]);
  const [cvs, setCvs] = useState<CvItem[]>([]);
  const [experts, setExperts] = useState<ExpertProfile[]>([]);
  const [activeTab, setActiveTab] = useState<FounderSectionTab>(() => {
    if (typeof window === 'undefined') return 'kyc';
    try {
      const saved = window.sessionStorage.getItem('nayopro_founder_active_tab_v1');
      const validPersistedTabs: FounderSectionTab[] = [
        'kyc',
        'captures',
        'debts',
        'claims',
        'super-controls',
        'experts',
        'clients',
        'sellers',
        'suppliers',
        'products',
        'orders',
        'videos',
        'pubs',
        'cvs',
        'staff-boss',
      ];
      if (saved && saved !== 'ciel-ouvert' && validPersistedTabs.includes(saved as FounderSectionTab)) {
        return saved as FounderSectionTab;
      }
    } catch {
      // ignore storage errors
    }
    return 'kyc';
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      if (activeTab && activeTab !== 'ciel-ouvert') {
        window.sessionStorage.setItem('nayopro_founder_active_tab_v1', activeTab);
      } else {
        window.sessionStorage.removeItem('nayopro_founder_active_tab_v1');
      }
    } catch {
      // ignore storage errors
    }
  }, [activeTab]);
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionQueries, setSectionQueries] = useState<Partial<Record<FounderSectionTab, string>>>({});
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [confirmBanClaimId, setConfirmBanClaimId] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [refreshingList, setRefreshingList] = useState(false);
  const [reconnectingAuth, setReconnectingAuth] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    text: string;
    isError?: boolean;
    needsAuth?: boolean;
    actionUrl?: string;
    actionLabel?: string;
  } | null>(null);

  // Live bridge states
  const [kycList, setKycList] = useState<KycSubmission[]>(() => getKycSubmissions());
  const [paymentCaptures, setPaymentCaptures] = useState<PaymentCapture[]>(() => getPaymentCaptures());
  const [vendorDebts, setVendorDebts] = useState<VendorDebt[]>(() => getVendorDebts());
  const [nayoClaims, setNayoClaims] = useState<NayoClaim[]>(() => getNayoClaims());
  const [cielOuvertState, setCielOuvertState] = useState<CielOuvertSessionState>(() => getCielOuvertSessionState());
  const [cielOuvertSchedule, setCielOuvertSchedule] = useState<CielOuvertScheduleConfig | null>(null);
  const [togglingCo, setTogglingCo] = useState(false);

  useEffect(() => {
    let active = true;
    const unsubRealtime = subscribeCielOuvertOnline(({ schedule }) => {
      if (active) setCielOuvertSchedule(schedule);
    });
    api.getCielOuvertState()
      .then((res) => {
        if (active && res?.schedule) {
          setCielOuvertSchedule(res.schedule);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
      unsubRealtime();
    };
  }, []);
  const [cielOuvertVendors, setCielOuvertVendors] = useState<CielOuvertVendorRecord[]>(() => getCielOuvertVendors());
  const [controls, setControls] = useState<GlobalAdminControls>(() => getGlobalAdminControls());
  const [adminAccounts, setAdminAccounts] = useState<AdminRegisteredAccount[]>(() => getAdminRegisteredAccounts());
  const [adminOrders, setAdminOrders] = useState<AdminOrderRecord[]>(() => getAdminOrders());
  const [tvConfig, setTvConfig] = useState<NayoTvAdminConfig>(() => getNayoTvConfig());
  const [founderSloganInput, setFounderSloganInput] = useState<string>(() => getCustomSlogan());
  const [founderSloganSavedNotice, setFounderSloganSavedNotice] = useState<string | null>(null);
  const isEditingFounderSloganRef = useRef(false);
  const isEditingTvConfigRef = useRef(false);

  useEffect(() => {
    const handleSloganUpdated = () => {
      if (isEditingFounderSloganRef.current) return;
      setFounderSloganInput(getCustomSlogan());
    };
    window.addEventListener('nayopro_slogan_updated', handleSloganUpdated);
    window.addEventListener('storage', handleSloganUpdated);
    const unsubSlogan = subscribeR32SloganOnline((cfg) => {
      if (isEditingFounderSloganRef.current) return;
      setFounderSloganInput(cfg.slogan);
    });
    const unsubMaint = subscribeR32MaintenanceStandbyOnline((cfg) => {
      if (isEditingTvConfigRef.current) return;
      setTvConfig((prev) => ({
        ...prev,
        headline: cfg.tvConfig.headline,
        tickerText: cfg.tvConfig.tickerText,
        standbySeconds: cfg.temps_veille_secondes,
        autoPlayVideos: cfg.tvConfig.autoPlayVideos,
        showSubscriptionsBar: cfg.tvConfig.showSubscriptionsBar,
        updatedAt: cfg.updatedAt || prev.updatedAt,
      }));
    });
    return () => {
      window.removeEventListener('nayopro_slogan_updated', handleSloganUpdated);
      window.removeEventListener('storage', handleSloganUpdated);
      unsubSlogan();
      unsubMaint();
    };
  }, []);

  const handleSaveFounderSlogan = async () => {
    const clean = (founderSloganInput || '').trim() || DEFAULT_OFFICIAL_SLOGAN;
    try {
      const res = await api.updateR32Setting('slogan_defilant', { slogan: clean });
      const okMsg = formatR32SuccessMessage(`Slogan « ${clean} »`, res);
      isEditingFounderSloganRef.current = false;
      saveCustomSlogan(clean);
      setFounderSloganInput(clean);
      setFounderSloganSavedNotice(okMsg);
      setFeedbackMsg({ text: okMsg });
      setTimeout(() => setFounderSloganSavedNotice(null), 5000);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Échec enregistrement slogan dans Firestore.';
      setFeedbackMsg({ text: errMsg, isError: true });
    }
  };

  // Modals: Preview, Reject, Resolve Claim, View Details, Universal Full Editor, INSCRIRE 5-Role
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [rejectModalTarget, setRejectModalTarget] = useState<{ type: 'kyc' | 'capture'; id: string } | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');
  const [resolveClaimTarget, setResolveClaimTarget] = useState<NayoClaim | null>(null);
  const [resolveMatriculeInput, setResolveMatriculeInput] = useState('');
  const [resolveMatriculeError, setResolveMatriculeError] = useState<string | null>(null);
  const [savingControls, setSavingControls] = useState(false);

  const [viewModal, setViewModal] = useState<ViewModalPayload | null>(null);
  const [editorTarget, setEditorTarget] = useState<EditorTarget | null>(null);
  const [savingEditor, setSavingEditor] = useState(false);
  const [editorUploading, setEditorUploading] = useState(false);
  const [editorUploadProgress, setEditorUploadProgress] = useState(0);
  const [editorUploadLabel, setEditorUploadLabel] = useState('');

  // Bouton INSCRIRE (5 Rôles : Entreprise, Client, Vendeur, Fournisseur, Expert)
  const [inscrireOpen, setInscrireOpen] = useState(false);
  const [inscrireRole, setInscrireRole] = useState<AdminAccountRoleType>('ENTREPRISE');
  const [inscrireName, setInscrireName] = useState('');
  const [inscrirePhone, setInscrirePhone] = useState('');
  const [inscrireEmail, setInscrireEmail] = useState('');
  const [inscrireCategory, setInscrireCategory] = useState('');
  const [inscrireProvince, setInscrireProvince] = useState('Kinshasa');
  const [inscrireCommune, setInscrireCommune] = useState('Gombe');
  const [inscrireAddress, setInscrireAddress] = useState('');
  const [inscrireSecretCode, setInscrireSecretCode] = useState('1234');
  const [inscrireWalletActive, setInscrireWalletActive] = useState(true);
  const [inscrireNotes, setInscrireNotes] = useState('');
  const [inscrireBusy, setInscrireBusy] = useState(false);

  useEffect(() => {
    if (externalOpenInscrireTick && externalOpenInscrireTick > 0) {
      if (externalInscrireRole) setInscrireRole(externalInscrireRole);
      setInscrireOpen(true);
    }
  }, [externalOpenInscrireTick, externalInscrireRole]);

  useEffect(() => {
    const handleKyc = (e: Event) => setKycList((e as CustomEvent).detail || getKycSubmissions());
    const handleCaps = (e: Event) => setPaymentCaptures((e as CustomEvent).detail || getPaymentCaptures());
    const handleDebts = (e: Event) => setVendorDebts((e as CustomEvent).detail || getVendorDebts());
    const handleClaims = (e: Event) => setNayoClaims((e as CustomEvent).detail || getNayoClaims());
    const handleCoVendors = (e: Event) => setCielOuvertVendors((e as CustomEvent).detail || getCielOuvertVendors());
    const handleCtrl = (e: Event) => setControls((e as CustomEvent).detail || getGlobalAdminControls());
    const handleAccounts = (e: Event) => setAdminAccounts((e as CustomEvent).detail || getAdminRegisteredAccounts());
    const handleOrders = (e: Event) => setAdminOrders((e as CustomEvent).detail || getAdminOrders());
    const handleTv = (e: Event) => setTvConfig((e as CustomEvent).detail || getNayoTvConfig());

    window.addEventListener('nayopro_kyc_updated', handleKyc);
    window.addEventListener('nayopro_captures_updated', handleCaps);
    window.addEventListener('nayopro_debts_updated', handleDebts);
    window.addEventListener('nayopro_claims_updated', handleClaims);
    window.addEventListener('nayopro_ciel_ouvert_vendors_updated', handleCoVendors);
    window.addEventListener('nayopro_controls_updated', handleCtrl);
    window.addEventListener('nayopro_admin_accounts_updated', handleAccounts);
    window.addEventListener('nayopro_admin_orders_updated', handleOrders);
    window.addEventListener('nayopro_tv_config_updated', handleTv);

    return () => {
      window.removeEventListener('nayopro_kyc_updated', handleKyc);
      window.removeEventListener('nayopro_captures_updated', handleCaps);
      window.removeEventListener('nayopro_debts_updated', handleDebts);
      window.removeEventListener('nayopro_claims_updated', handleClaims);
      window.removeEventListener('nayopro_ciel_ouvert_vendors_updated', handleCoVendors);
      window.removeEventListener('nayopro_controls_updated', handleCtrl);
      window.removeEventListener('nayopro_admin_accounts_updated', handleAccounts);
      window.removeEventListener('nayopro_admin_orders_updated', handleOrders);
      window.removeEventListener('nayopro_tv_config_updated', handleTv);
    };
  }, []);

  useEffect(() => {
    const unsubProducts = subscribeAllProduitsMarcheOnline((list) => {
      setProducts(Array.isArray(list) ? list : []);
    }, 500);
    const unsubCvs = subscribeCvsPaginated(500, (list) => {
      setCvs(Array.isArray(list) ? list : []);
    });
    const unsubExperts = subscribeAllExpertsOnline((list) => {
      setExperts(Array.isArray(list) ? list : []);
    }, 500);

    return () => {
      unsubProducts();
      unsubCvs();
      unsubExperts();
    };
  }, []);

  // Fusionner les listes réelles (API/Firestore + comptes créés par Admin + KYC)
  const mergedClients = useMemo<AdminRegisteredAccount[]>(() => {
    const byKey = new Map<string, AdminRegisteredAccount>();
    for (const u of users) {
      if (u.role === 'ADMIN') continue;
      if (u.role === 'CLIENT') {
        byKey.set(u.id, {
          id: u.id,
          roleType: 'CLIENT',
          name: u.name,
          phone: u.phone,
          email: u.email,
          category: 'Client NAYO PRO',
          province: u.province || 'Kinshasa',
          commune: u.commune || 'Gombe',
          address: u.quartier || u.commune,
          matricule: u.matricule || `NAYO-CL-${u.id.slice(-4).toUpperCase()}`,
          secretCode: u.hasSecretCode ? '****' : '0000',
          status: u.suspended ? 'BLOQUÉ' : 'ACTIF',
          walletActivated: false,
          createdAt: u.createdAt || new Date().toISOString(),
        });
      }
    }
    for (const acc of adminAccounts) {
      if (acc.roleType === 'CLIENT' || acc.roleType === 'ENTREPRISE') {
        byKey.set(acc.id, acc);
      }
    }
    return Array.from(byKey.values());
  }, [users, adminAccounts]);

  const mergedSellers = useMemo<AdminRegisteredAccount[]>(() => {
    const byKey = new Map<string, AdminRegisteredAccount>();
    for (const p of providers) {
      if (p.accountCategory === 'VENDEUR') {
        byKey.set(p.id, {
          id: p.id,
          roleType: 'VENDEUR',
          name: p.name,
          phone: p.whatsapp || p.phone || '',
          email: p.email,
          category: p.profession || 'Vendeur Marché',
          province: p.province || 'Kinshasa',
          commune: p.commune || 'Gombe',
          address: p.quartier || p.commune,
          matricule: p.matricule || 'NAYO-VD',
          secretCode: '0000',
          status: p.subscriptionStatus === 'SUSPENDU' ? 'BLOQUÉ' : p.subscriptionStatus === 'ACTIF' ? 'ACTIF' : 'EN ATTENTE',
          walletActivated: p.subscriptionStatus === 'ACTIF',
          createdAt: p.createdAt || new Date().toISOString(),
        });
      }
    }
    for (const k of kycList) {
      if (k.role === 'VENDEUR' || k.role === 'ENTREPRISE') {
        const key = k.userId || k.id;
        if (!byKey.has(key)) {
          byKey.set(key, {
            id: key,
            roleType: k.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'VENDEUR',
            name: k.fullName,
            phone: k.phone,
            email: k.email,
            category: k.tradeProfession || 'Boutique Vendeur',
            province: k.province,
            commune: k.commune,
            address: k.addressExact || k.quartier,
            matricule: k.matricule,
            secretCode: '0000',
            status: k.status === 'VALIDE' ? 'ACTIF' : k.status === 'REJETE' ? 'BLOQUÉ' : 'EN ATTENTE',
            walletActivated: k.isWalletActivated,
            createdAt: k.submittedAt,
          });
        }
      }
    }
    for (const acc of adminAccounts) {
      if (acc.roleType === 'VENDEUR' || acc.roleType === 'ENTREPRISE') {
        byKey.set(acc.id, acc);
      }
    }
    return Array.from(byKey.values());
  }, [providers, kycList, adminAccounts]);

  const mergedSuppliers = useMemo<AdminRegisteredAccount[]>(() => {
    const byKey = new Map<string, AdminRegisteredAccount>();
    for (const p of providers) {
      if (p.accountCategory === 'FOURNISSEUR') {
        byKey.set(p.id, {
          id: p.id,
          roleType: 'FOURNISSEUR',
          name: p.name,
          phone: p.whatsapp || p.phone || '',
          email: p.email,
          category: p.profession || 'Fournisseur Gros',
          province: p.province || 'Kinshasa',
          commune: p.commune || 'Gombe',
          address: p.quartier || p.commune,
          matricule: p.matricule || 'NAYO-FO',
          secretCode: '0000',
          status: p.subscriptionStatus === 'SUSPENDU' ? 'BLOQUÉ' : p.subscriptionStatus === 'ACTIF' ? 'ACTIF' : 'EN ATTENTE',
          walletActivated: p.subscriptionStatus === 'ACTIF',
          createdAt: p.createdAt || new Date().toISOString(),
        });
      }
    }
    for (const k of kycList) {
      if (k.role === 'FOURNISSEUR') {
        const key = k.userId || k.id;
        if (!byKey.has(key)) {
          byKey.set(key, {
            id: key,
            roleType: 'FOURNISSEUR',
            name: k.fullName,
            phone: k.phone,
            email: k.email,
            category: k.tradeProfession || 'Fournisseur Matériaux',
            province: k.province,
            commune: k.commune,
            address: k.addressExact || k.quartier,
            matricule: k.matricule,
            secretCode: '0000',
            status: k.status === 'VALIDE' ? 'ACTIF' : k.status === 'REJETE' ? 'BLOQUÉ' : 'EN ATTENTE',
            walletActivated: k.isWalletActivated,
            createdAt: k.submittedAt,
          });
        }
      }
    }
    for (const acc of adminAccounts) {
      if (acc.roleType === 'FOURNISSEUR') {
        byKey.set(acc.id, acc);
      }
    }
    return Array.from(byKey.values());
  }, [providers, kycList, adminAccounts]);

  const mergedExperts = useMemo<ExpertProfile[]>(() => {
    const byId = new Map<string, ExpertProfile>();
    for (const e of experts) byId.set(e.id, e);
    for (const p of providers) {
      if (p.accountCategory === 'EXPERT' && !byId.has(p.id)) {
        byId.set(p.id, p);
      }
    }
    for (const acc of adminAccounts) {
      if (acc.roleType === 'EXPERT' && !byId.has(acc.id)) {
        byId.set(acc.id, {
          id: acc.id,
          userId: acc.id,
          accountType: 'PRESTATAIRE',
          accountCategory: 'EXPERT',
          matricule: acc.matricule,
          name: acc.name,
          profession: acc.category || 'Expert NAYO PRO',
          departmentId: 'dept-01',
          province: acc.province,
          commune: acc.commune,
          quartier: acc.address,
          zones: [acc.commune],
          phone: acc.phone,
          whatsapp: acc.phone,
          email: acc.email || '',
          priceCdf: null,
          priceLabel: 'Sur devis',
          description: acc.notes || acc.category || 'Expert inscrit par Administrateur',
          verified: acc.status === 'ACTIF',
          whatsappVerified: true,
          availability: 'Disponible',
          rating: 5,
          reviewCount: 1,
          viewsCount: 0,
          requestsCount: 0,
          declaredRevenueCdf: 0,
          avatarKey: 'batiment',
          realizations: [],
          subscriptionStatus: acc.status === 'ACTIF' ? 'ACTIF' : acc.status === 'BLOQUÉ' ? 'SUSPENDU' : 'EN ATTENTE',
          subscriptionStartAt: acc.createdAt,
          subscriptionEndAt: null,
          createdAt: acc.createdAt,
        });
      }
    }
    return Array.from(byId.values());
  }, [experts, providers, adminAccounts]);

  const mergedOrders = useMemo<AdminOrderRecord[]>(() => {
    const byId = new Map<string, AdminOrderRecord>();
    for (const o of adminOrders) byId.set(o.id, o);
    for (const mo of materialOrders) {
      if (!byId.has(mo.id)) {
        byId.set(mo.id, {
          id: mo.id,
          orderNumber: mo.orderNumber || `CMD-${mo.id.slice(-5).toUpperCase()}`,
          clientName: mo.clientName,
          clientPhone: mo.clientPhone,
          vendorName: 'Boutique Marché NAYO PRO',
          vendorPhone: '',
          itemName: mo.materialName,
          quantity: mo.quantity,
          amountUsd: Math.round((mo.totalCdf / (controls.tauxUSD || 2300)) * 100) / 100,
          amountCdf: mo.totalCdf,
          paymentMode: 'NAYO PRO (Protégé 20%)',
          status:
            mo.status === 'ANNULÉE'
              ? 'ANNULÉE'
              : mo.status === 'LIVRÉE'
                ? 'LIVRÉE'
                : mo.status === 'EN LIVRAISON'
                  ? 'EN LIVRAISON'
                  : mo.status === 'Confirmée'
                    ? 'CONFIRMÉE'
                    : 'EN ATTENTE',
          createdAt: mo.createdAt,
          note: `${mo.province || 'Kinshasa'} · ${mo.commune}`,
        });
      }
    }
    return Array.from(byId.values());
  }, [adminOrders, materialOrders, controls.tauxUSD]);

  const videoAds = useMemo(() => ads.filter((a) => isVideoBillboardAd(a)), [ads]);

  const totals = useMemo(() => {
    let views = 0;
    let voirClicks = 0;
    let whatsappClicks = 0;
    for (const ad of ads) {
      views += getAdExactViews(ad);
      voirClicks += getAdExactVoirClicks(ad);
      whatsappClicks += getAdExactWhatsappClicks(ad);
    }
    return {
      views,
      voirClicks,
      whatsappClicks,
      totalAds: ads.length,
      totalVideos: videoAds.length,
      totalProducts: products.length,
      totalCvs: cvs.length,
      totalExperts: mergedExperts.length,
      pendingKyc: kycList.filter((k) => k.status === 'EN_ATTENTE').length,
      pendingCaps: paymentCaptures.filter((c) => c.status === 'EN_ATTENTE').length,
      activeDebtsCount: vendorDebts.filter((d) => d.status !== 'PAYEE').length,
      openClaimsCount: nayoClaims.filter((c) => c.status === 'OUVERTE' || c.status === 'CONVOQUE_AU_CENTRE').length,
    };
  }, [ads, videoAds.length, products.length, cvs.length, mergedExperts.length, kycList, paymentCaptures, vendorDebts, nayoClaims]);

  const globalNeedle = searchQuery.trim().toLowerCase();
  const activePointNeedle = (sectionQueries[activeTab] || '').trim().toLowerCase();

  const matchesPoint = (tab: FounderSectionTab, ...parts: Array<string | number | undefined | null>) => {
    const joined = parts.map((p) => String(p ?? '')).join(' ').toLowerCase();
    const tabQ = (sectionQueries[tab] || '').trim().toLowerCase();
    if (globalNeedle && !joined.includes(globalNeedle)) return false;
    if (tabQ && !joined.includes(tabQ)) return false;
    return true;
  };

  const filteredVideos = useMemo(
    () => videoAds.filter((ad) => matchesPoint('videos', ad.title, getAdAuthorName(ad), getAdWhatsapp(ad), ad.description, ad.status)),
    [videoAds, globalNeedle, sectionQueries.videos]
  );

  const filteredAds = useMemo(
    () => ads.filter((ad) => matchesPoint('pubs', ad.title, getAdAuthorName(ad), getAdWhatsapp(ad), ad.description, ad.status)),
    [ads, globalNeedle, sectionQueries.pubs]
  );

  const filteredProducts = useMemo(
    () => products.filter((m) => matchesPoint('products', m.name, m.supplier, m.whatsapp || m.sellerPhone, m.province, m.commune, m.category)),
    [products, globalNeedle, sectionQueries.products]
  );

  const filteredCvs = useMemo(
    () => cvs.filter((c) => matchesPoint('cvs', c.nom, c.metier, c.experience, c.whatsapp, c.ville)),
    [cvs, globalNeedle, sectionQueries.cvs]
  );

  const filteredExperts = useMemo(
    () => mergedExperts.filter((e) => matchesPoint('experts', e.name, e.profession, e.whatsapp || e.phone, e.province, e.commune, e.matricule)),
    [mergedExperts, globalNeedle, sectionQueries.experts]
  );

  const filteredClients = useMemo(
    () => mergedClients.filter((c) => matchesPoint('clients', c.name, c.phone, c.matricule, c.category, c.commune, c.province, c.email)),
    [mergedClients, globalNeedle, sectionQueries.clients]
  );

  const filteredSellers = useMemo(
    () => mergedSellers.filter((s) => matchesPoint('sellers', s.name, s.phone, s.matricule, s.category, s.commune, s.province)),
    [mergedSellers, globalNeedle, sectionQueries.sellers]
  );

  const filteredSuppliers = useMemo(
    () => mergedSuppliers.filter((s) => matchesPoint('suppliers', s.name, s.phone, s.matricule, s.category, s.commune, s.province)),
    [mergedSuppliers, globalNeedle, sectionQueries.suppliers]
  );

  const filteredOrders = useMemo(
    () => mergedOrders.filter((o) => matchesPoint('orders', o.orderNumber, o.clientName, o.clientPhone, o.vendorName, o.itemName, o.status)),
    [mergedOrders, globalNeedle, sectionQueries.orders]
  );

  const filteredCoVendors = useMemo(
    () => cielOuvertVendors.filter((v) => matchesPoint('ciel-ouvert', v.name, v.tableType, v.commune, v.whatsapp, v.tradeKind, v.status)),
    [cielOuvertVendors, globalNeedle, sectionQueries['ciel-ouvert']]
  );

  const filteredKyc = useMemo(
    () => kycList.filter((k) => matchesPoint('kyc', k.fullName, k.matricule, k.phone, k.tradeProfession, k.commune, k.role)),
    [kycList, globalNeedle, sectionQueries.kyc]
  );

  const filteredCaptures = useMemo(
    () => paymentCaptures.filter((c) => matchesPoint('captures', c.payerName, c.payerPhone, c.beneficiaryName, c.targetRef, c.transactionRef, c.operator)),
    [paymentCaptures, globalNeedle, sectionQueries.captures]
  );

  const filteredDebts = useMemo(
    () => vendorDebts.filter((d) => matchesPoint('debts', d.vendorName, d.vendorPhone, d.vendorMatricule, d.orderNumber, d.status)),
    [vendorDebts, globalNeedle, sectionQueries.debts]
  );

  const filteredClaims = useMemo(
    () => nayoClaims.filter((c) => matchesPoint('claims', c.clientName, c.clientPhone, c.vendorName, c.vendorPhone, c.vendorMatricule, c.reason)),
    [nayoClaims, globalNeedle, sectionQueries.claims]
  );

  const handleRefreshFounderList = async () => {
    if (refreshingList) return;
    setRefreshingList(true);
    setFeedbackMsg(null);
    try {
      await fetchOnlineBillboardAds(true).catch(() => []);
      setKycList(getKycSubmissions());
      setPaymentCaptures(getPaymentCaptures());
      setVendorDebts(getVendorDebts());
      setNayoClaims(getNayoClaims());
      setCielOuvertState(getCielOuvertSessionState());
      setCielOuvertVendors(getCielOuvertVendors());
      setControls(getGlobalAdminControls());
      setAdminAccounts(getAdminRegisteredAccounts());
      setAdminOrders(getAdminOrders());
      setTvConfig(getNayoTvConfig());
      onDataChanged?.();
      setFeedbackMsg({ text: 'Toutes les données ont été actualisées en direct.' });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      setFeedbackMsg({
        text: raw.replace(/^\[[^\]]+\]\s*/, '').trim() || 'Actualisation impossible.',
        isError: true,
        needsAuth: !firebaseAuth.currentUser,
      });
    } finally {
      setRefreshingList(false);
    }
  };

  const handleReconnectGoogle = async () => {
    if (reconnectingAuth) return;
    setReconnectingAuth(true);
    try {
      await ensureAdminFirebaseSession({ interactive: true });
      setFeedbackMsg({ text: `Connecté avec ${ADMIN_FOUNDER_EMAIL}. Synchronisation active.` });
      onDataChanged?.();
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      setFeedbackMsg({
        text: raw.replace(/^\[[^\]]+\]\s*/, '').trim() || 'Connexion annulée, réessayez.',
        isError: true,
        needsAuth: !firebaseAuth.currentUser,
      });
    } finally {
      setReconnectingAuth(false);
    }
  };

  const handleConfirmDelete = async (
    kind: 'AD' | 'PRODUCT' | 'CV' | 'EXPERT' | 'KYC' | 'CAPTURE' | 'DEBT' | 'CLAIM' | 'CO_VENDOR' | 'ACCOUNT' | 'ORDER',
    id: string,
    label: string,
    adObj?: BillboardAd
  ) => {
    const key = `${kind}:${id}`;
    if (deletingKey) return;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      window.setTimeout(() => {
        setConfirmDeleteKey((prev) => (prev === key ? null : prev));
      }, 4500);
      return;
    }
    setConfirmDeleteKey(null);
    setFeedbackMsg(null);
    setDeletingKey(key);
    try {
      if (kind === 'AD') {
        if (onDeleteAd && adObj) {
          await onDeleteAd(adObj);
        } else if (getAuthToken()) {
          await api.adminDeleteAd(id).catch(() => null);
          await deleteBillboardAdOnline(id).catch(() => null);
        } else {
          await deleteBillboardAdOnline(id);
        }
      } else if (kind === 'PRODUCT') {
        await api.adminDeleteMaterial(id).catch(() => {});
        await deleteMaterialOnline(id).catch(() => {});
      } else if (kind === 'CV') {
        await deleteCvOnline(id).catch(() => {});
      } else if (kind === 'EXPERT') {
        const matchedExp = [...experts, ...providers].find((e) => e.id === id);
        const matchedUser = users.find((u) => u.id === id || u.providerId === id);
        const phone = matchedUser?.phone || matchedExp?.whatsapp || undefined;
        const email = matchedUser?.email || undefined;
        const targetUserId = matchedUser?.id || id;
        await Promise.all([
          deleteProviderOnline(id).catch(() => {}),
          deleteUserCompletelyOnline({
            id: targetUserId,
            phone,
            email,
            providerId: id,
          }).catch(() => {}),
          api.adminDeleteUser(targetUserId, {
            phone,
            email,
            providerId: id,
            name: label,
          }).catch(() => {}),
        ]);
        setAdminAccounts(deleteAdminRegisteredAccount(targetUserId, phone));
      } else if (kind === 'KYC') {
        setKycList(deleteKycSubmission(id));
      } else if (kind === 'CAPTURE') {
        setPaymentCaptures(deletePaymentCapture(id));
      } else if (kind === 'DEBT') {
        setVendorDebts(deleteVendorDebt(id));
      } else if (kind === 'CLAIM') {
        setNayoClaims(deleteNayoClaim(id));
      } else if (kind === 'CO_VENDOR') {
        setCielOuvertVendors(deleteCielOuvertVendor(id));
      } else if (kind === 'ACCOUNT') {
        const matchedAcc = adminAccounts.find((a) => a.id === id);
        const matchedUser = users.find((u) => u.id === id);
        const phone = matchedAcc?.phone || matchedUser?.phone || undefined;
        const email = matchedAcc?.email || matchedUser?.email || undefined;
        const providerId = matchedUser?.providerId || undefined;
        await deleteUserCompletelyOnline({
          id,
          phone,
          email,
          providerId,
        });
        await api.adminDeleteUser(id, {
          phone,
          email,
          providerId,
          name: label,
        }).catch(() => {});
        setAdminAccounts(deleteAdminRegisteredAccount(id, phone));
      } else if (kind === 'ORDER') {
        setAdminOrders(deleteAdminOrder(id));
      }
      setFeedbackMsg({ text: `Suppression réussie : « ${label} » a été supprimé.` });
      onDataChanged?.();
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const isTech = /^\s*\{/.test(rawMessage) || /permission|insufficient|auth\//i.test(rawMessage);
      setFeedbackMsg({
        text: isTech ? "Action impossible, vérifiez votre connexion." : (rawMessage.replace(/^\[[^\]]+\]\s*/, '').trim() || "Action impossible, vérifiez votre connexion."),
        isError: true,
        needsAuth: !getAuthToken() && !firebaseAuth.currentUser,
      });
    } finally {
      setDeletingKey(null);
    }
  };

  // Action handlers (KYC, Captures, Dettes, Réclamations, Ciel Ouvert, Contrôle Global)
  const handleActivateWallet = (kyc: KycSubmission) => {
    const updated = activateVendorKycWallet(kyc.id);
    setKycList(updated);
    setFeedbackMsg({
      text: `Wallet NAYO PRO activé pour ${kyc.fullName} ! Numéro officiel lié : ${kyc.phone} (Matricule : ${kyc.matricule}).`,
    });
  };

  const handleApprovePaymentCapture = (capture: PaymentCapture) => {
    const updated = validatePaymentCapture(capture.id);
    setPaymentCaptures(updated);
    setFeedbackMsg({
      text: `Preuve de paiement de ${capture.amount} ${capture.currency} par ${capture.payerName} (${capture.transactionRef}) validée !`,
    });
  };

  const handleConfirmRejection = () => {
    if (!rejectModalTarget) return;
    const reason = rejectionReasonInput.trim() || 'Document non conforme ou illisible.';
    if (rejectModalTarget.type === 'kyc') {
      setKycList(rejectVendorKycDossier(rejectModalTarget.id, reason));
      setFeedbackMsg({ text: `Dossier refusé. Motif : « ${reason} »` });
    } else {
      setPaymentCaptures(rejectPaymentCapture(rejectModalTarget.id, reason));
      setFeedbackMsg({ text: `Capture de paiement rejetée. Motif : « ${reason} »` });
    }
    setRejectModalTarget(null);
    setRejectionReasonInput('');
  };

  const handleSendReminder3h = (debt: VendorDebt) => {
    const res = sendDebt3hReminder(debt.id);
    setVendorDebts(res.list);
    setFeedbackMsg({
      text: `Rappel commission 20% enregistré pour ${debt.vendorName} !`,
      actionUrl: res.whatsappUrl,
      actionLabel: 'Envoyer sur WhatsApp',
    });
  };

  const handleSettleDebt = (debt: VendorDebt) => {
    setVendorDebts(clearDebtAndUnblock(debt.id));
    setFeedbackMsg({ text: `Dette de ${debt.debtUsd} $ réglée pour ${debt.vendorName}. Boutique débloquée !` });
  };

  const handleToggleBlockDebt = (debt: VendorDebt) => {
    setVendorDebts(toggleVendorDebtBlock(debt.id, !debt.blocked));
    setFeedbackMsg({ text: `Statut modifié : ${debt.vendorName} est ${!debt.blocked ? 'BLOQUÉ' : 'DÉBLOQUÉ'}.` });
  };

  const handleSendSummons = (claim: NayoClaim) => {
    const res = sendCentreSummons(claim.id);
    setNayoClaims(res.list);
    setFeedbackMsg({
      text: `Convocation prête pour ${claim.vendorName} (délai ${claim.deadlineHours === 72 ? '72h' : '7 jours'}).`,
      actionUrl: res.whatsappUrl,
      actionLabel: 'Transmettre sur WhatsApp',
    });
  };

  const handleConfirmResolveAtCentre = () => {
    if (!resolveClaimTarget) return;
    const input = resolveMatriculeInput.trim();
    if (!input) {
      setResolveMatriculeError('Veuillez saisir le Code Matricule vérifié au Centre NAYO PRO.');
      return;
    }
    setResolveMatriculeError(null);
    setNayoClaims(resolveClaimAtCentre(resolveClaimTarget.id, input));
    setFeedbackMsg({
      text: `Litige réglé au Centre NAYO PRO pour ${resolveClaimTarget.vendorName} (${input}). Compte débloqué !`,
    });
    setResolveClaimTarget(null);
    setResolveMatriculeInput('');
  };

  const handlePermanentBan = (claim: NayoClaim) => {
    if (confirmBanClaimId !== claim.id) {
      setConfirmBanClaimId(claim.id);
      window.setTimeout(() => setConfirmBanClaimId((prev) => (prev === claim.id ? null : prev)), 4500);
      return;
    }
    setConfirmBanClaimId(null);
    setNayoClaims(applyPermanentBanToClaim(claim.id));
    setFeedbackMsg({
      text: `SANCTION APPLIQUÉE : ${claim.vendorName} (${claim.vendorMatricule}) bloqué définitivement.`,
      isError: true,
    });
  };

  const handleToggleCielOuvert = async (targetActive?: boolean) => {
    if (targetActive === undefined && !cielOuvertSchedule) {
      setFeedbackMsg({
        text: 'Lecture de l’état réel Firestore en cours, patientez un instant.',
        isError: true,
      });
      return;
    }
    setTogglingCo(true);
    try {
      const nextActive = targetActive !== undefined ? targetActive : !cielOuvertSchedule?.enabled;
      const res = await api.adminToggleCielOuvert(nextActive);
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
      setFeedbackMsg({
        text: res.schedule.enabled
          ? `Enregistré pour tout le monde - ${timeStr} (Kinshasa) : MARCHÉ CIEL OUVERT ACTIVÉ (${res.schedule.mode}).`
          : `Enregistré pour tout le monde - ${timeStr} (Kinshasa) : MARCHÉ CIEL OUVERT DÉSACTIVÉ — Le marché et le bouton d’entrée sont retirés pour le public (données conservées).`,
      });
    } catch (e) {
      setFeedbackMsg({
        text: e instanceof Error ? e.message : 'Erreur lors du basculement Ciel Ouvert Firestore',
        isError: true,
      });
    } finally {
      setTogglingCo(false);
    }
  };

  const handleSaveControlsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingControls(true);
    setFeedbackMsg(null);
    try {
      const saved = await saveGlobalAdminControls(controls);
      setControls(saved);
      setCielOuvertState(getCielOuvertSessionState());
      setFeedbackMsg({
        text: 'CONTRÔLE GLOBAL SYNCHRONISÉ : Tous les tarifs, taux, commissions et messages ont été propagés sur tout le site !',
      });
    } catch {
      setFeedbackMsg({ text: 'Erreur lors de la sauvegarde.', isError: true });
    } finally {
      setSavingControls(false);
    }
  };

  // INSCRIRE MODAL SUBMIT (5 Rôles : Entreprise, Client, Vendeur, Fournisseur, Expert)
  const openInscrireWithRole = (role: AdminAccountRoleType) => {
    setInscrireRole(role);
    setInscrireName('');
    setInscrirePhone('');
    setInscrireEmail('');
    setInscrireCategory(
      role === 'ENTREPRISE'
        ? 'Entreprise BTP & Services'
        : role === 'EXPERT'
          ? 'Ingénieur / Technicien'
          : role === 'VENDEUR'
            ? 'Boutique & Matériaux'
            : role === 'FOURNISSEUR'
              ? 'Grossiste & Dépôt'
              : 'Client NAYO PRO'
    );
    setInscrireAddress('');
    setInscrireNotes('');
    setInscrireWalletActive(role !== 'CLIENT');
    setInscrireOpen(true);
  };

  const handleSubmitInscrire = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inscrireName.trim()) {
      setFeedbackMsg({ text: 'Veuillez renseigner au moins le Nom et le Téléphone.', isError: true });
      return;
    }
    const inscrirePhoneCheck = validateStrictPhone(inscrirePhone, { required: true });
    if (!inscrirePhoneCheck.ok) {
      setFeedbackMsg({
        text: inscrirePhoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19',
        isError: true,
      });
      return;
    }
    setInscrireBusy(true);
    setFeedbackMsg(null);
    try {
      const matricule = generateMatriculeForRole(inscrireRole);
      const id = `adm-${inscrireRole.toLowerCase()}-${Date.now()}`;
      const newAcc: AdminRegisteredAccount = {
        id,
        roleType: inscrireRole,
        name: inscrireName.trim(),
        phone: inscrirePhoneCheck.canonical,
        email: inscrireEmail.trim() || undefined,
        category: inscrireCategory.trim() || inscrireRole,
        province: inscrireProvince,
        commune: inscrireCommune.trim() || 'Gombe',
        address: inscrireAddress.trim() || inscrireCommune.trim() || 'Gombe',
        matricule,
        secretCode: /^\d{4}$/.test(inscrireSecretCode.trim()) ? inscrireSecretCode.trim() : '1234',
        status: 'ACTIF',
        walletActivated: inscrireRole === 'CLIENT' ? false : inscrireWalletActive,
        notes: inscrireNotes.trim() || undefined,
        createdAt: new Date().toISOString(),
      };

      const nextAccounts = upsertAdminRegisteredAccount(newAcc);
      setAdminAccounts(nextAccounts);
      setKycList(getKycSubmissions());

      // Synchroniser aussi côté serveur / Firestore si possible
      if (inscrireRole !== 'CLIENT') {
        const mappedAccountCat =
          inscrireRole === 'ENTREPRISE'
            ? 'ENTREPRISE'
            : inscrireRole === 'VENDEUR'
              ? 'VENDEUR'
              : inscrireRole === 'FOURNISSEUR'
                ? 'FOURNISSEUR'
                : 'EXPERT';
        await api
          .adminCreateAndActivateMember({
            name: newAcc.name,
            phone: newAcc.phone,
            role: inscrireRole === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
            accountCategory: mappedAccountCat,
            profession: newAcc.category,
            province: newAcc.province,
            commune: newAcc.commune,
            categoryCode: 'C',
            operator: 'M-Pesa',
            amountCdf: controls.priceExpertCdf || 10000,
            transactionRef: `ADM-REG-${Date.now().toString(36).toUpperCase()}`,
          })
          .then(async (res) => {
            if (res?.provider) {
              await publishProviderAndSubscriberOnline(res.provider, { requireGoogleAuth: false }).catch(() => {});
            }
          })
          .catch(() => {});

        if (inscrireRole === 'EXPERT') {
          await publishExpertDirectOnline({
            nom: newAcc.name,
            domaine: newAcc.category,
            whatsapp: newAcc.phone,
            ville: newAcc.commune,
            description: newAcc.notes || `${newAcc.category} · ${newAcc.province}`,
          }).catch(() => {});
        }
      }

      setInscrireOpen(false);
      setFeedbackMsg({
        text: `${inscrireRole} inscrit(e) avec succès : ${newAcc.name} (${newAcc.phone}) · Matricule : ${newAcc.matricule} · Code Secret : ${newAcc.secretCode}`,
      });
      // Basculer directement sur l'onglet correspondant pour le voir tout de suite
      setActiveTab(
        inscrireRole === 'CLIENT'
          ? 'clients'
          : inscrireRole === 'VENDEUR'
            ? 'sellers'
            : inscrireRole === 'FOURNISSEUR'
              ? 'suppliers'
              : inscrireRole === 'EXPERT'
                ? 'experts'
                : 'sellers'
      );
      onDataChanged?.();
    } finally {
      setInscrireBusy(false);
    }
  };

  // Ouvrir l'éditeur "ÉCRIRE / AJOUTER" dans le point actif
  const handleAddInCurrentSection = (tab: FounderSectionTab) => {
    const nowIso = new Date().toISOString();
    if (tab === 'kyc') {
      setEditorTarget({
        kind: 'kyc',
        isNew: true,
        data: {
          id: `kyc-${Date.now()}`,
          userId: `usr-${Date.now()}`,
          fullName: '',
          role: 'VENDEUR',
          phone: '+243 ',
          email: '',
          province: 'Kinshasa',
          commune: 'Gombe',
          quartier: '',
          addressExact: '',
          matricule: generateMatriculeForRole('VENDEUR'),
          idCardPhotoUrl: DEFAULT_NAYO_AD_IMAGE,
          tradeProfession: '',
          submittedAt: nowIso,
          status: 'VALIDE',
          isWalletActivated: true,
        },
      });
    } else if (tab === 'captures') {
      setEditorTarget({
        kind: 'capture',
        isNew: true,
        data: {
          id: `pay-cap-${Date.now()}`,
          submittedAt: nowIso,
          payerName: '',
          payerPhone: '+243 ',
          beneficiaryName: 'NAYO PRO Plateforme',
          beneficiaryPhone: '+243 821 338 794',
          targetType: 'COMMANDE_MARCHE',
          targetRef: `NAYO-FAC-${Math.floor(100 + Math.random() * 900)}`,
          amount: 50,
          currency: 'USD',
          operator: 'M-Pesa',
          transactionRef: `MP${Date.now().toString().slice(-8)}`,
          screenshotUrl: DEFAULT_NAYO_AD_IMAGE,
          status: 'VALIDE',
        },
      });
    } else if (tab === 'debts') {
      setEditorTarget({
        kind: 'debt',
        isNew: true,
        data: {
          id: `debt-${Date.now()}`,
          vendorId: `v-${Date.now()}`,
          vendorName: '',
          vendorPhone: '+243 ',
          vendorMatricule: generateMatriculeForRole('VENDEUR'),
          orderNumber: `NAYO-FAC-${Math.floor(100 + Math.random() * 900)}`,
          saleAmountUsd: 100,
          debtUsd: 20,
          createdAt: nowIso,
          hoursElapsed: 0,
          status: 'IMPAYEE',
          reminderCount: 0,
          blocked: false,
        },
      });
    } else if (tab === 'claims') {
      setEditorTarget({
        kind: 'claim',
        isNew: true,
        data: {
          id: `claim-${Date.now()}`,
          clientId: `cli-${Date.now()}`,
          clientName: '',
          clientPhone: '+243 ',
          vendorId: `v-${Date.now()}`,
          vendorName: '',
          vendorPhone: '+243 ',
          vendorMatricule: generateMatriculeForRole('VENDEUR'),
          reason: '',
          severity: 'PETITE',
          deadlineHours: 72,
          createdAt: nowIso,
          hoursElapsed: 0,
          status: 'OUVERTE',
          strikesCount: 1,
        },
      });
    } else if (tab === 'ciel-ouvert') {
      setEditorTarget({
        kind: 'co-vendor',
        isNew: true,
        data: {
          id: `co-v-${Date.now()}`,
          name: '',
          tableType: 'Table 1 Jour',
          tablePriceUsd: cielOuvertState.tablePrices.table1Day || 25,
          tradeKind: 'ACHETER',
          commune: 'Gombe · Kinshasa',
          whatsapp: '+243 ',
          status: 'ACTIF',
          liveVideoUrl: DEFAULT_NAYO_AD_IMAGE,
          products: [
            {
              id: `co-p-${Date.now()}`,
              name: 'Article Vedette Live',
              priceUsd: 25,
              description: 'Disponible en direct sur Ciel Ouvert (0% commission)',
              photoUrl: DEFAULT_NAYO_AD_IMAGE,
            },
          ],
        },
      });
    } else if (tab === 'super-controls') {
      setFeedbackMsg({ text: 'Tous les champs de Contrôle Global ci-dessous sont débloqués et modifiables directement.' });
    } else if (tab === 'clients') {
      openInscrireWithRole('CLIENT');
    } else if (tab === 'sellers') {
      openInscrireWithRole('VENDEUR');
    } else if (tab === 'suppliers') {
      openInscrireWithRole('FOURNISSEUR');
    } else if (tab === 'experts') {
      openInscrireWithRole('EXPERT');
    } else if (tab === 'products') {
      setEditorTarget({
        kind: 'product',
        isNew: true,
        data: {
          id: `prod-${Date.now()}`,
          sellerId: 'admin-market',
          name: '',
          category: 'Matériaux',
          unit: 'Unité',
          priceCdf: 25000,
          supplier: 'Dépôt NAYO PRO',
          whatsapp: '+243 ',
          sellerPhone: '+243 ',
          province: 'Kinshasa',
          commune: 'Gombe',
          visualKey: 'ciment',
          description: '',
          inStock: true,
          photoUrl: DEFAULT_NAYO_AD_IMAGE,
        },
      });
    } else if (tab === 'orders') {
      setEditorTarget({
        kind: 'order',
        isNew: true,
        data: {
          id: `ord-${Date.now()}`,
          orderNumber: `CMD-NAYO-${Math.floor(100 + Math.random() * 900)}`,
          clientName: '',
          clientPhone: '+243 ',
          vendorName: '',
          vendorPhone: '+243 ',
          itemName: '',
          quantity: 1,
          amountUsd: 50,
          amountCdf: 115000,
          paymentMode: 'NAYO PRO (Protégé 20%)',
          status: 'CONFIRMÉE',
          createdAt: nowIso,
          note: '',
        },
      });
    } else if (tab === 'videos' || tab === 'pubs') {
      setEditorTarget({
        kind: 'ad',
        isNew: true,
        data: {
          id: `ad-${Date.now()}`,
          providerId: 'admin-founder',
          providerName: 'NAYOPRO',
          accountCategory: 'ENTREPRISE',
          providerProvince: 'Kinshasa',
          providerCommune: 'Gombe',
          providerRating: 5,
          title: '',
          description: '',
          nomSociete: 'NAYOPRO',
          numeroWhatsapp: '+243 821 338 794',
          whatsappLink: '+243 821 338 794',
          priceLabel: 'Sur devis',
          visualKey: 'chantier',
          durationDays: 30,
          amountCdf: 0,
          operator: 'M-Pesa',
          transactionRef: `ADM-${Date.now().toString().slice(-6)}`,
          status: 'ACTIVE',
          startAt: nowIso,
          endAt: null,
          targetBlock: 'experts',
          position: 'HAUT',
          mediaType: tab === 'videos' ? 'VIDEO' : 'PHOTO',
          imageUrl: DEFAULT_NAYO_AD_IMAGE,
          videoUrl: '',
          createdAt: nowIso,
        },
      });
    } else if (tab === 'cvs') {
      setEditorTarget({
        kind: 'cv',
        isNew: true,
        data: {
          id: `cv-${Date.now()}`,
          nom: '',
          metier: '',
          experience: '3 ans',
          whatsapp: '+243 ',
          ville: 'Kinshasa',
          description: '',
          createdAt: nowIso,
        },
      });
    }
  };

  const handleEditorMediaUpload = async (file: File, expectedKind: 'PHOTO' | 'VIDEO') => {
    if (!editorTarget) return;
    if (expectedKind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setFeedbackMsg({ text: check.error, isError: true });
        return;
      }
    } else {
      const dur = await probeVideoDurationSec(file);
      const check = validateVideoFile(file, dur > 0 ? dur : undefined);
      if (!check.ok) {
        setFeedbackMsg({ text: check.error, isError: true });
        return;
      }
      if (dur > MAX_VIDEO_DURATION_SECONDS) {
        setFeedbackMsg({ text: 'Vidéo trop longue (max 5 minutes / 500 Mo).', isError: true });
        return;
      }
    }

    setEditorUploading(true);
    setEditorUploadProgress(2);
    setEditorUploadLabel(
      expectedKind === 'VIDEO'
        ? `Préparation & envoi vidéo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`
        : `Envoi photo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`
    );

    try {
      const url = await uploadBillboardMediaToStorage(file, {
        onProgress: (pct) => setEditorUploadProgress(Math.max(2, Math.min(100, Math.round(pct)))),
        onStatusNotice: (msg) => setEditorUploadLabel(msg),
      });
      setEditorTarget((prev) => {
        if (!prev) return prev;
        if (prev.kind === 'product') {
          return expectedKind === 'VIDEO'
            ? { ...prev, data: { ...prev.data, videoUrl: url, videoDataUrl: url } }
            : { ...prev, data: { ...prev.data, photoUrl: url, photoDataUrl: url } };
        }
        if (prev.kind === 'ad') {
          return expectedKind === 'VIDEO'
            ? {
                ...prev,
                data: {
                  ...prev.data,
                  videoUrl: url,
                  videoDataUrl: url,
                  mediaType: 'VIDEO',
                  mediaUrl: url,
                },
              }
            : {
                ...prev,
                data: {
                  ...prev.data,
                  imageUrl: url,
                  photoDataUrl: url,
                  imageUrls: [url, ...(prev.data.imageUrls || []).filter((u) => u && u !== DEFAULT_NAYO_AD_IMAGE && u !== url)].slice(0, 5),
                },
              };
        }
        if (prev.kind === 'expert') {
          return expectedKind === 'VIDEO'
            ? { ...prev, data: { ...prev.data, verificationVideoDataUrl: url } }
            : { ...prev, data: { ...prev.data, avatarDataUrl: url } };
        }
        if (prev.kind === 'cv' && expectedKind === 'PHOTO') {
          return { ...prev, data: { ...prev.data, photoUrl: url } };
        }
        if (prev.kind === 'co-vendor') {
          return { ...prev, data: { ...prev.data, liveVideoUrl: url } };
        }
        return prev;
      });
      setEditorUploadProgress(100);
      setFeedbackMsg({ text: `${expectedKind === 'VIDEO' ? 'Vidéo (max 500 Mo)' : 'Photo (max 50 Mo)'} chargée avec succès !` });
    } catch (err) {
      setFeedbackMsg({
        text: err instanceof Error ? err.message : "Échec de l'envoi du média.",
        isError: true,
      });
    } finally {
      setEditorUploading(false);
    }
  };

  // Sauvegarder depuis l'Éditeur Universel (plein pouvoir sur tous champs)
  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorTarget) return;
    setSavingEditor(true);
    try {
      if (editorTarget.kind === 'kyc') {
        setKycList(upsertKycSubmission(editorTarget.data));
        setFeedbackMsg({ text: `KYC enregistré pour ${editorTarget.data.fullName || editorTarget.data.matricule}.` });
      } else if (editorTarget.kind === 'capture') {
        setPaymentCaptures(upsertPaymentCapture(editorTarget.data));
        setFeedbackMsg({ text: `Paiement ${editorTarget.data.transactionRef} enregistré.` });
      } else if (editorTarget.kind === 'debt') {
        setVendorDebts(upsertVendorDebt(editorTarget.data));
        setFeedbackMsg({ text: `Dette ${editorTarget.data.orderNumber} enregistrée.` });
      } else if (editorTarget.kind === 'claim') {
        setNayoClaims(upsertNayoClaim(editorTarget.data));
        setFeedbackMsg({ text: `Réclamation pour ${editorTarget.data.vendorName} enregistrée.` });
      } else if (editorTarget.kind === 'co-vendor') {
        setCielOuvertVendors(upsertCielOuvertVendor(editorTarget.data));
        setFeedbackMsg({ text: `Vendeur Ciel Ouvert « ${editorTarget.data.name} » enregistré.` });
      } else if (editorTarget.kind === 'account') {
        const acc = editorTarget.data;
        const accPhoneCheck = validateStrictPhone(acc.phone, { required: false });
        if (!accPhoneCheck.ok) {
          setFeedbackMsg({
            text: accPhoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19',
            isError: true,
          });
          setSavingEditor(false);
          return;
        }
        const safeAcc = accPhoneCheck.canonical ? { ...acc, phone: accPhoneCheck.canonical } : acc;
        setAdminAccounts(upsertAdminRegisteredAccount(safeAcc));
        setKycList(getKycSubmissions());
        if (!editorTarget.isNew && users.some((u) => u.id === safeAcc.id)) {
          await api
            .adminUpdateUser(safeAcc.id, {
              name: safeAcc.name,
              phone: safeAcc.phone,
              email: safeAcc.email,
              province: safeAcc.province,
              commune: safeAcc.commune,
              accountCategory: safeAcc.roleType,
              suspended: safeAcc.status === 'BLOQUÉ' || safeAcc.status === 'ANNULÉ',
              subscriptionStatus: safeAcc.status === 'ACTIF' ? 'ACTIF' : safeAcc.status === 'EN ATTENTE' ? 'EN ATTENTE' : 'INACTIF',
            })
            .catch(() => {});
        }
        setFeedbackMsg({ text: `Fiche ${safeAcc.roleType} « ${safeAcc.name} » enregistrée.` });
      } else if (editorTarget.kind === 'expert') {
        const exp = editorTarget.data;
        const expPhoneRaw = exp.whatsapp || exp.phone || '';
        const expPhoneCheck = validateStrictPhone(expPhoneRaw, { required: false });
        if (!expPhoneCheck.ok) {
          setFeedbackMsg({
            text: expPhoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19',
            isError: true,
          });
          setSavingEditor(false);
          return;
        }
        const safeExp = expPhoneCheck.canonical
          ? { ...exp, phone: expPhoneCheck.canonical, whatsapp: expPhoneCheck.canonical }
          : exp;
        await publishProviderAndSubscriberOnline(safeExp, { requireGoogleAuth: false }).catch(async () => {
          await publishExpertDirectOnline({
            nom: safeExp.name,
            domaine: safeExp.profession,
            whatsapp: safeExp.whatsapp || safeExp.phone || '',
            ville: exp.commune,
            prix: exp.priceCdf ?? null,
            priceLabel: exp.priceLabel,
            description: exp.description,
          }).catch(() => {});
        });
        if (safeExp.userId && users.some((u) => u.id === safeExp.userId)) {
          await api
            .adminUpdateUser(safeExp.userId, {
              name: safeExp.name,
              phone: safeExp.whatsapp || safeExp.phone,
              province: safeExp.province,
              commune: safeExp.commune,
              profession: safeExp.profession,
              priceCdf: safeExp.priceCdf ?? null,
              priceLabel: safeExp.priceLabel,
              description: safeExp.description,
              avatarDataUrl: safeExp.avatarDataUrl,
              verificationVideoDataUrl: safeExp.verificationVideoDataUrl,
              subscriptionStatus: safeExp.subscriptionStatus,
              verified: safeExp.verified,
            })
            .catch(() => {});
        }
        setExperts((prev) => {
          const exists = prev.some((p) => p.id === safeExp.id);
          return exists ? prev.map((p) => (p.id === safeExp.id ? safeExp : p)) : [safeExp, ...prev];
        });
        setFeedbackMsg({ text: `Expert « ${safeExp.name} » mis à jour en direct.` });
      } else if (editorTarget.kind === 'product') {
        const mat = editorTarget.data;
        await publishMaterialOnline(mat, { requireGoogleAuth: false }).catch(() => {});
        if (editorTarget.isNew) {
          await api
            .adminCreateMaterial({
              name: mat.name,
              category: mat.category,
              unit: mat.unit,
              priceCdf: mat.priceCdf,
              supplier: mat.supplier,
              sellerPhone: mat.whatsapp || mat.sellerPhone,
              whatsapp: mat.whatsapp || mat.sellerPhone,
              province: mat.province,
              commune: mat.commune,
              description: mat.description,
              inStock: mat.inStock,
              photoUrl: mat.photoDataUrl || mat.photoUrl,
              videoUrl: mat.videoUrl,
            })
            .catch(() => {});
        } else {
          await api
            .adminUpdateMaterial(mat.id, {
              name: mat.name,
              category: mat.category,
              unit: mat.unit,
              priceCdf: mat.priceCdf,
              supplier: mat.supplier,
              sellerPhone: mat.whatsapp || mat.sellerPhone,
              whatsapp: mat.whatsapp || mat.sellerPhone,
              province: mat.province,
              commune: mat.commune,
              description: mat.description,
              inStock: mat.inStock,
              photoUrl: mat.photoDataUrl || mat.photoUrl,
              videoUrl: mat.videoUrl,
            })
            .catch(() => {});
        }
        setProducts((prev) => {
          const exists = prev.some((p) => p.id === mat.id);
          return exists ? prev.map((p) => (p.id === mat.id ? mat : p)) : [mat, ...prev];
        });
        setFeedbackMsg({ text: `Produit « ${mat.name} » enregistré dans le Marché.` });
      } else if (editorTarget.kind === 'order') {
        setAdminOrders(upsertAdminOrder(editorTarget.data));
        setFeedbackMsg({ text: `Commande « ${editorTarget.data.orderNumber} » enregistrée.` });
      } else if (editorTarget.kind === 'ad') {
        const ad = editorTarget.data;
        const resolvedStatus = ad.status || 'ACTIVE';
        const resolvedMediaType = ad.videoUrl ? 'VIDEO' : ad.mediaType || 'PHOTO';
        const resolvedPrimaryMedia = ad.videoUrl || ad.imageUrl || ad.photoDataUrl || DEFAULT_NAYO_AD_IMAGE;
        if (editorTarget.isNew) {
          await publishBillboardAdOnline(
            {
              ...ad,
              status: resolvedStatus,
              mediaType: resolvedMediaType,
              mediaUrl: resolvedPrimaryMedia,
            },
            { requireGoogleAuth: false }
          ).catch(() => {});
          await api
            .adminCreateAd({
              adType: ad.adType || 'compte',
              nomSociete: ad.nomSociete || ad.providerName || 'NAYOPRO',
              numeroWhatsapp: ad.numeroWhatsapp || ad.whatsappLink || '+243821338794',
              isFounderAd: ad.isFounderAd ?? true,
              title: ad.title || 'Campagne NAYOPRO',
              description: ad.description || '',
              priceLabel: ad.priceLabel,
              imageUrl: ad.imageUrl || ad.photoDataUrl || DEFAULT_NAYO_AD_IMAGE,
              videoUrl: ad.videoUrl,
              mediaType: resolvedMediaType,
              mediaUrl: resolvedPrimaryMedia,
              whatsappLink: ad.numeroWhatsapp || ad.whatsappLink,
              targetScope: ad.targetScope || 'RDC',
              targetProvince: ad.providerProvince || ad.targetProvince || 'Kinshasa',
              targetCommune: ad.providerCommune || ad.targetCommune || 'Gombe',
              durationDays: ad.durationDays || 30,
              status: resolvedStatus === 'ACTIVE' ? 'ACTIVE' : 'EN PAUSE',
            })
            .catch(() => {});
        } else {
          await updateBillboardAdOnline(ad.id, {
            title: ad.title,
            description: ad.description || '',
            priceLabel: ad.priceLabel,
            whatsappLink: ad.numeroWhatsapp || ad.whatsappLink,
            targetProvince: ad.providerProvince || ad.targetProvince,
            targetCommune: ad.providerCommune || ad.targetCommune,
            status: resolvedStatus,
            videoUrl: ad.videoUrl,
            imageUrl: ad.imageUrl,
            mediaType: resolvedMediaType,
          }).catch(() => {});
          await api
            .adminUpdateAd(ad.id, {
              title: ad.title,
              description: ad.description || '',
              priceLabel: ad.priceLabel,
              whatsappLink: ad.numeroWhatsapp || ad.whatsappLink,
              numeroWhatsapp: ad.numeroWhatsapp || ad.whatsappLink,
              nomSociete: ad.nomSociete || ad.providerName,
              providerProvince: ad.providerProvince,
              providerCommune: ad.providerCommune,
              status: resolvedStatus,
              videoUrl: ad.videoUrl,
              imageUrl: ad.imageUrl,
              mediaType: resolvedMediaType,
              mediaUrl: resolvedPrimaryMedia,
            })
            .catch(() => {});
        }
        setFeedbackMsg({ text: `Publicité / Vidéo « ${ad.title} » enregistrée.` });
        onDataChanged?.();
      } else if (editorTarget.kind === 'cv') {
        const cv = editorTarget.data;
        await publishCvOnline({
          nom: cv.nom,
          metier: cv.metier,
          experience: cv.experience,
          whatsapp: cv.whatsapp,
          ville: cv.ville,
          description: cv.description,
          photoUrl: cv.photoUrl,
        }).catch(() => {});
        setCvs((prev) => {
          const exists = prev.some((c) => c.id === cv.id);
          return exists ? prev.map((c) => (c.id === cv.id ? cv : c)) : [cv, ...prev];
        });
        setFeedbackMsg({ text: `CV de « ${cv.nom} » enregistré.` });
      }
      setEditorTarget(null);
      setEditorUploadProgress(0);
      setEditorUploadLabel('');
      onDataChanged?.();
    } finally {
      setSavingEditor(false);
    }
  };

  // Helper boutons Plein Pouvoir sur chaque ligne
  const renderRowPowerActions = (opts: {
    deleteKind: 'AD' | 'PRODUCT' | 'CV' | 'EXPERT' | 'KYC' | 'CAPTURE' | 'DEBT' | 'CLAIM' | 'CO_VENDOR' | 'ACCOUNT' | 'ORDER';
    id: string;
    label: string;
    adObj?: BillboardAd;
    onView: () => void;
    onEdit: () => void;
    onCancel?: () => void;
    extra?: React.ReactNode;
  }) => {
    const key = `${opts.deleteKind}:${opts.id}`;
    const confirming = confirmDeleteKey === key;
    const busy = deletingKey === key;
    return (
      <div className="inline-flex flex-wrap items-center justify-end gap-1">
        {opts.extra}
        <button
          type="button"
          onClick={opts.onView}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#071A3E] text-[11px] font-bold"
          title="Voir tous les détails"
        >
          <Eye className="w-3.5 h-3.5 text-sky-700" />
          <span>Voir</span>
        </button>
        <button
          type="button"
          onClick={opts.onEdit}
          className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-950 text-[11px] font-black"
          title="Modifier / Écrire tous les champs"
        >
          <Edit3 className="w-3.5 h-3.5" />
          <span>Modifier</span>
        </button>
        {opts.onCancel && (
          <button
            type="button"
            onClick={opts.onCancel}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-amber-900 text-[11px] font-bold"
            title="Annuler"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>Annuler</span>
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleConfirmDelete(opts.deleteKind, opts.id, opts.label, opts.adObj)}
          className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-black ${
            confirming ? 'bg-red-800 text-white ring-2 ring-red-300' : 'bg-red-600 hover:bg-red-700 text-white'
          } disabled:opacity-50`}
          title="Supprimer / Effacer"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
        </button>
      </div>
    );
  };

  // LOUPE + CASE DE RECHERCHE PAR POINT (en haut de chaque onglet/point)
  const renderPointLoupeBar = (tab: FounderSectionTab, count: number) => {
    const meta = SECTION_SEARCH_META[tab];
    const currentQ = sectionQueries[tab] || '';
    return (
      <div className="mb-4 p-3.5 rounded-2xl bg-slate-50 border-2 border-[#071A3E]/15 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex-1 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 text-xs font-black text-[#071A3E] shrink-0">
            <span className="w-7 h-7 rounded-xl bg-[#071A3E] text-[#FFC107] flex items-center justify-center">
              <Search className="w-4 h-4" />
            </span>
            <span>{meta.title}</span>
            <span className="px-2 py-0.5 rounded-full bg-[#00C2A8]/20 text-[#071A3E] font-mono-num text-[11px]">
              {count}
            </span>
          </div>

          <div className="relative flex-1 min-w-[210px]">
            <Search className="w-4 h-4 text-[#071A3E] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={currentQ}
              onChange={(e) =>
                setSectionQueries((prev) => ({
                  ...prev,
                  [tab]: e.target.value,
                }))
              }
              placeholder={meta.placeholder}
              className="w-full h-10 pl-9 pr-20 rounded-xl bg-white border-2 border-slate-300 focus:border-[#00C2A8] text-xs font-bold text-slate-900 placeholder:text-slate-400 focus:outline-none"
            />
            {currentQ && (
              <button
                type="button"
                onClick={() =>
                  setSectionQueries((prev) => ({
                    ...prev,
                    [tab]: '',
                  }))
                }
                className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[10px] font-black text-slate-700"
              >
                <Eraser className="w-3 h-3" />
                <span>Effacer</span>
              </button>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleAddInCurrentSection(tab)}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>{meta.addLabel}</span>
        </button>
      </div>
    );
  };

  return (
    <section
      aria-label="ADMIN FONDATEUR - NAYOPRO"
      className="bg-white rounded-3xl border-2 border-[#071A3E] shadow-xl overflow-hidden"
    >
      {/* En-tête ADMIN FONDATEUR - PLEIN POUVOIR */}
      <div className="bg-gradient-to-r from-[#071A3E] via-[#0A2558] to-[#071A3E] text-white px-5 py-4 sm:px-6 sm:py-5 space-y-4 border-b border-white/15">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#FFC107] text-[#071A3E] text-[11px] font-black uppercase tracking-wider">
              <Crown className="w-3.5 h-3.5" />
              <span>ADMIN PLEIN POUVOIR TOTAL · LIÉ À TOUT LE SITE NAYO PRO</span>
            </div>
            <h2 className="font-display font-black text-xl sm:text-2xl tracking-tight text-white flex flex-wrap items-center gap-2">
              ADMIN FONDATEUR - NAYOPRO
              {Boolean(cielOuvertSchedule?.enabled) && (
                <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#071A3E] text-[11px] font-black animate-pulse">
                  CIEL OUVERT EN DIRECT
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-300">
              Loupe dans chaque point · Voir, Modifier, Écrire, Ajouter, Effacer, Supprimer, Annuler partout · Inscription directe · Toutes les pages du site
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
            <button
              type="button"
              onClick={() => openInscrireWithRole('ENTREPRISE')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 shadow-lg ring-2 ring-white/25"
            >
              <UserPlus className="w-4 h-4" />
              <span>INSCRIRE (5 RÔLES)</span>
            </button>
            <button
              type="button"
              onClick={() => void handleRefreshFounderList()}
              disabled={refreshingList}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshingList ? 'animate-spin' : ''}`} />
              <span>ACTUALISER</span>
            </button>
            <button
              type="button"
              disabled={togglingCo || !cielOuvertSchedule}
              onClick={() => handleToggleCielOuvert()}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-black whitespace-nowrap shrink-0 shadow-lg ring-2 ring-white/20 transition-all disabled:opacity-60 ${
                !cielOuvertSchedule
                  ? 'bg-slate-700 text-white'
                  : cielOuvertSchedule.enabled
                    ? 'bg-amber-400 hover:bg-amber-300 text-[#071A3E]'
                    : 'bg-red-600 hover:bg-red-500 text-white'
              }`}
              title="BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ]"
            >
              <Radio className={`w-3.5 h-3.5 ${cielOuvertSchedule?.enabled ? 'animate-pulse text-red-600' : ''}`} />
              <span>
                {!cielOuvertSchedule
                  ? 'MARCHÉ : CHARGEMENT...'
                  : `MARCHÉ : ${cielOuvertSchedule.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'}`}
              </span>
            </button>
            <div className="relative w-full sm:w-64 lg:w-72">
              <Search className="w-4 h-4 text-[#FFC107] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Loupe Globale : Nom, Tél, Matricule..."
                className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/10 border border-white/25 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#00C2A8]"
              />
            </div>
          </div>
        </div>

        {/* RACCOURCIS RAPIDES : INSCRIRE EN 1 CLIC + OUVRIR TOUTES LES PAGES DU SITE SANS SORTIR D'ADMIN */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 pt-2 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-black text-[#00C2A8] uppercase tracking-wider mr-1">
              INSCRIRE DIRECT :
            </span>
            {(
              [
                { role: 'ENTREPRISE', label: '+ Entreprise' },
                { role: 'CLIENT', label: '+ Client' },
                { role: 'VENDEUR', label: '+ Vendeur' },
                { role: 'FOURNISSEUR', label: '+ Fournisseur' },
                { role: 'EXPERT', label: '+ Expert' },
              ] as const
            ).map((btn) => (
              <button
                key={btn.role}
                type="button"
                onClick={() => openInscrireWithRole(btn.role)}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-[#00C2A8] hover:text-[#071A3E] text-white text-[11px] font-black transition-colors border border-white/15"
              >
                {btn.label}
              </button>
            ))}
          </div>

          {(onOpenSitePage || onOpenStandbyTv) && (
            <div className="flex flex-wrap items-center lg:justify-end gap-1.5">
              <span className="text-[10px] font-black text-[#FFC107] uppercase tracking-wider mr-1">
                PAGES DU SITE :
              </span>
              {onOpenSitePage && (
                <>
                  <button
                    type="button"
                    onClick={() => onOpenSitePage('home')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-[#FFC107] hover:text-[#071A3E] text-[11px] font-black"
                  >
                    <Home className="w-3.5 h-3.5" />
                    <span>Accueil</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSitePage('experts')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-[#FFC107] hover:text-[#071A3E] text-[11px] font-black"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Page Expert</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSitePage('market')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-[#FFC107] hover:text-[#071A3E] text-[11px] font-black"
                  >
                    <ShoppingBag className="w-3.5 h-3.5" />
                    <span>Page Marché</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSitePage('ciel-ouvert')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-400 text-[#071A3E] hover:bg-amber-300 text-[11px] font-black"
                  >
                    <Radio className="w-3.5 h-3.5" />
                    <span>Ciel Ouvert</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSitePage('profile')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/15 hover:bg-[#FFC107] hover:text-[#071A3E] text-[11px] font-black"
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>Page Profil</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenSitePage('wallet')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-400 text-[#071A3E] hover:bg-emerald-300 text-[11px] font-black"
                  >
                    <Wallet className="w-3.5 h-3.5" />
                    <span>Wallet</span>
                  </button>
                </>
              )}
              {onOpenStandbyTv && (
                <button
                  type="button"
                  onClick={onOpenStandbyTv}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[11px] font-black"
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>NAYO PRO TV</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* KPIS TEMPS RÉEL (5 HUBS PRINCIPAUX) */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <button
            type="button"
            onClick={() => setActiveTab('kyc')}
            className={`rounded-2xl p-3.5 text-left border transition-all ${
              activeTab === 'kyc'
                ? 'bg-[#071A3E] text-white border-[#071A3E] shadow'
                : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-black uppercase">
              <span className={activeTab === 'kyc' ? 'text-[#00C2A8]' : 'text-emerald-700'}>1. KYC &amp; WALLETS</span>
              <FileCheck2 className="w-4 h-4" />
            </div>
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">{totals.pendingKyc}</p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'kyc' ? 'text-slate-300' : 'text-slate-500'}`}>
              En attente d&apos;activation
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('captures')}
            className={`rounded-2xl p-3.5 text-left border transition-all ${
              activeTab === 'captures'
                ? 'bg-[#071A3E] text-white border-[#071A3E] shadow'
                : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-black uppercase">
              <span className={activeTab === 'captures' ? 'text-[#FFC107]' : 'text-amber-700'}>2. PAIEMENTS</span>
              <Upload className="w-4 h-4" />
            </div>
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">{totals.pendingCaps}</p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'captures' ? 'text-slate-300' : 'text-slate-500'}`}>
              Captures reçues
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('debts')}
            className={`rounded-2xl p-3.5 text-left border transition-all ${
              activeTab === 'debts'
                ? 'bg-[#071A3E] text-white border-[#071A3E] shadow'
                : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-black uppercase">
              <span className={activeTab === 'debts' ? 'text-red-400' : 'text-red-700'}>3. DETTES 20%</span>
              <DollarSign className="w-4 h-4" />
            </div>
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">{totals.activeDebtsCount}</p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'debts' ? 'text-slate-300' : 'text-slate-500'}`}>
              Commissions &amp; 24h
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('claims')}
            className={`rounded-2xl p-3.5 text-left border transition-all ${
              activeTab === 'claims'
                ? 'bg-[#071A3E] text-white border-[#071A3E] shadow'
                : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-black uppercase">
              <span className={activeTab === 'claims' ? 'text-amber-400' : 'text-indigo-700'}>4. RÉCLAMATIONS</span>
              <ShieldAlert className="w-4 h-4" />
            </div>
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">{totals.openClaimsCount}</p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'claims' ? 'text-slate-300' : 'text-slate-500'}`}>
              Convocations Centre
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ciel-ouvert')}
            className={`rounded-2xl p-3.5 text-left border transition-all ${
              activeTab === 'ciel-ouvert'
                ? 'bg-[#071A3E] text-white border-[#071A3E] shadow'
                : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-black uppercase">
              <span className={activeTab === 'ciel-ouvert' ? 'text-amber-400' : 'text-amber-700'}>
                5. CIEL OUVERT
              </span>
              <Radio className={`w-4 h-4 ${cielOuvertSchedule?.enabled ? 'text-amber-500 animate-pulse' : ''}`} />
            </div>
            <p className="font-mono-num font-black text-lg mt-1 truncate">
              {!cielOuvertSchedule
                ? 'Lecture...'
                : cielOuvertSchedule.enabled
                  ? 'EN DIRECT (OR)'
                  : 'Désactivé'}
            </p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'ciel-ouvert' ? 'text-slate-300' : 'text-slate-500'}`}>
              0% comm. · {cielOuvertVendors.length} tables
            </p>
          </button>
        </div>

        {feedbackMsg && (
          <div
            role={feedbackMsg.isError ? 'alert' : 'status'}
            className={`px-4 py-3 rounded-xl text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
              feedbackMsg.isError
                ? 'bg-red-50 border-2 border-red-500 text-red-900'
                : 'bg-emerald-50 border border-emerald-300 text-emerald-950'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedbackMsg.isError ? (
                <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
              )}
              <span className="break-words">{feedbackMsg.text}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {feedbackMsg.actionUrl && (
                <a
                  href={feedbackMsg.actionUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px]"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>{feedbackMsg.actionLabel || 'Ouvrir WhatsApp'}</span>
                </a>
              )}
              {feedbackMsg.needsAuth && (
                <button
                  type="button"
                  disabled={reconnectingAuth}
                  onClick={() => void handleReconnectGoogle()}
                  className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-[11px]"
                >
                  {reconnectingAuth ? 'Connexion...' : `Se reconnecter (${ADMIN_FOUNDER_EMAIL})`}
                </button>
              )}
              <button
                type="button"
                onClick={() => setFeedbackMsg(null)}
                className="p-1 rounded-lg hover:bg-black/10"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BARRE DES 15 POINTS ADMIN (TOUTES LES PARTIES DU SITE) */}
      <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 flex flex-wrap gap-1.5 bg-white">
        {(
          [
            { key: 'kyc', label: `1. KYC (${filteredKyc.length})`, icon: <FileCheck2 className="w-3.5 h-3.5" />, badge: totals.pendingKyc },
            { key: 'captures', label: `2. Paiements (${filteredCaptures.length})`, icon: <Upload className="w-3.5 h-3.5" />, badge: totals.pendingCaps },
            { key: 'debts', label: `3. Dettes 20% (${filteredDebts.length})`, icon: <DollarSign className="w-3.5 h-3.5" />, badge: totals.activeDebtsCount },
            { key: 'claims', label: `4. Réclamations (${filteredClaims.length})`, icon: <ShieldAlert className="w-3.5 h-3.5" />, badge: totals.openClaimsCount },
            { key: 'ciel-ouvert', label: `5. Ciel Ouvert (${filteredCoVendors.length})`, icon: <Radio className="w-3.5 h-3.5 text-amber-500" /> },
            { key: 'super-controls', label: `6. Le Cœur`, icon: <Sliders className="w-3.5 h-3.5 text-[#00C2A8]" /> },
            { key: 'experts', label: `Experts (${filteredExperts.length})`, icon: <UserCheck className="w-3.5 h-3.5" /> },
            { key: 'clients', label: `Clients (${filteredClients.length})`, icon: <Users className="w-3.5 h-3.5" /> },
            { key: 'sellers', label: `Vendeurs (${filteredSellers.length})`, icon: <Store className="w-3.5 h-3.5" /> },
            { key: 'suppliers', label: `Fournisseurs (${filteredSuppliers.length})`, icon: <Truck className="w-3.5 h-3.5" /> },
            { key: 'products', label: `Produits (${filteredProducts.length})`, icon: <Package className="w-3.5 h-3.5" /> },
            { key: 'orders', label: `Commandes (${filteredOrders.length})`, icon: <ShoppingCart className="w-3.5 h-3.5" /> },
            { key: 'videos', label: `NAYO PRO TV (${filteredVideos.length})`, icon: <Video className="w-3.5 h-3.5" /> },
            { key: 'pubs', label: `Pubs (${filteredAds.length})`, icon: <Megaphone className="w-3.5 h-3.5" /> },
            { key: 'cvs', label: `CVs (${filteredCvs.length})`, icon: <Briefcase className="w-3.5 h-3.5" /> },
            { key: 'staff-boss', label: `👥 Équipe, Codes & Identités`, icon: <Users className="w-3.5 h-3.5 text-[#FFC107]" /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-t-xl text-xs font-black border-b-2 transition-colors ${
              activeTab === tab.key
                ? 'border-[#071A3E] bg-[#071A3E] text-[#FFC107]'
                : 'border-transparent text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {'badge' in tab && tab.badge ? (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                  activeTab === tab.key ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-red-500 text-white'
                }`}
              >
                {tab.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* CONTENU DE CHAQUE POINT EN DIRECT */}
      <div className="p-4 sm:p-5 overflow-x-auto">
        {/* 1. KYC & WALLETS */}
        {activeTab === 'kyc' && (
          <div className="space-y-4">
            {renderPointLoupeBar('kyc', filteredKyc.length)}
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200">
              <h3 className="font-display font-extrabold text-sm text-emerald-950 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Validation des Documents &amp; Activation du Numéro Wallet NAYO PRO
              </h3>
              <p className="text-xs text-emerald-800 mt-0.5">
                Vérifiez les pièces, activez le Wallet officiel ou modifiez/supprimez/ajoutez n&apos;importe quel dossier KYC.
              </p>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Demandeur</th>
                  <th className="py-2.5 px-3">Rôle &amp; Matricule</th>
                  <th className="py-2.5 px-3">Téléphone &amp; Adresse</th>
                  <th className="py-2.5 px-3 text-center">Pièce d&apos;Identité</th>
                  <th className="py-2.5 px-3 text-center">Statut Wallet</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredKyc.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucun document KYC trouvé.
                    </td>
                  </tr>
                ) : (
                  filteredKyc.map((kyc) => (
                    <tr key={kyc.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-black text-[#071A3E]">
                        <div className="flex items-center gap-2">
                          <img
                            src={kyc.avatarUrl || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=150&q=80'}
                            alt={kyc.fullName}
                            className="w-8 h-8 rounded-full object-cover border border-slate-300"
                          />
                          <div>
                            <p className="font-extrabold text-[#071A3E]">{kyc.fullName}</p>
                            <p className="text-[10px] text-slate-500">{kyc.tradeProfession || 'Commerce général'}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded font-black text-[10px] bg-[#071A3E] text-[#FFC107]">
                          {kyc.matricule}
                        </span>
                        <p className="text-[10px] text-slate-600 font-bold mt-0.5">{kyc.role}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-mono-num font-bold text-slate-800">{kyc.phone}</p>
                        <p className="text-[10px] text-slate-500">{kyc.commune} · {kyc.quartier}</p>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(kyc.idCardPhotoUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-bold border border-slate-200"
                        >
                          <ZoomIn className="w-3.5 h-3.5 text-[#00C2A8]" />
                          <span>Voir ID</span>
                        </button>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {kyc.isWalletActivated ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-[11px]">
                            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                            WALLET CERTIFIÉ
                          </span>
                        ) : kyc.status === 'REJETE' ? (
                          <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-900 font-extrabold text-[11px]">
                            REJETÉ / ANNULÉ
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[11px]">
                            EN ATTENTE
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {renderRowPowerActions({
                          deleteKind: 'KYC',
                          id: kyc.id,
                          label: kyc.fullName,
                          extra: !kyc.isWalletActivated ? (
                            <button
                              type="button"
                              onClick={() => handleActivateWallet(kyc)}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] inline-flex items-center gap-1"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>Activer</span>
                            </button>
                          ) : undefined,
                          onView: () =>
                            setViewModal({
                              title: kyc.fullName,
                              subtitle: `${kyc.role} · ${kyc.matricule}`,
                              imageUrl: kyc.idCardPhotoUrl,
                              whatsapp: kyc.phone,
                              fields: [
                                { label: 'Téléphone / Wallet', value: kyc.phone },
                                { label: 'Email', value: kyc.email || '-' },
                                { label: 'Activité / Métier', value: kyc.tradeProfession || '-' },
                                { label: 'Localisation', value: `${kyc.province} · ${kyc.commune} · ${kyc.quartier}` },
                                { label: 'Adresse exacte', value: kyc.addressExact || '-' },
                                { label: 'Statut', value: `${kyc.status} (${kyc.isWalletActivated ? 'Wallet Actif' : 'Non activé'})` },
                              ],
                              onEdit: () => {
                                setViewModal(null);
                                setEditorTarget({ kind: 'kyc', data: { ...kyc } });
                              },
                              onCancelItem: () => {
                                setKycList(cancelKycSubmission(kyc.id));
                                setViewModal(null);
                              },
                            }),
                          onEdit: () => setEditorTarget({ kind: 'kyc', data: { ...kyc } }),
                          onCancel: () => {
                            setKycList(cancelKycSubmission(kyc.id));
                            setFeedbackMsg({ text: `Dossier KYC de ${kyc.fullName} annulé.` });
                          },
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 2. CAPTURES & PAIEMENTS */}
        {activeTab === 'captures' && (
          <div className="space-y-4">
            {renderPointLoupeBar('captures', filteredCaptures.length)}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Date &amp; Client</th>
                  <th className="py-2.5 px-3">Destination / Facture</th>
                  <th className="py-2.5 px-3">Montant &amp; Opérateur</th>
                  <th className="py-2.5 px-3">Réf Mobile Money</th>
                  <th className="py-2.5 px-3 text-center">Capture</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCaptures.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucune capture de paiement trouvée.
                    </td>
                  </tr>
                ) : (
                  filteredCaptures.map((cap) => (
                    <tr key={cap.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <p className="font-extrabold text-[#071A3E]">{cap.payerName}</p>
                        <p className="font-mono-num text-[11px] text-slate-500">{cap.payerPhone} · {formatExactDate(cap.submittedAt)}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded font-black text-[10px] bg-slate-200 text-slate-800">
                          {cap.targetRef}
                        </span>
                        <p className="text-[10px] text-slate-600 mt-0.5">{cap.beneficiaryName}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-mono-num font-black text-sm text-[#071A3E]">{cap.amount} {cap.currency}</p>
                        <p className="text-[10px] font-bold text-indigo-700">{cap.operator}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono-num font-bold text-slate-700">{cap.transactionRef}</td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(cap.screenshotUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] text-[11px] font-bold"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Capture</span>
                        </button>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {renderRowPowerActions({
                          deleteKind: 'CAPTURE',
                          id: cap.id,
                          label: cap.transactionRef,
                          extra:
                            cap.status === 'EN_ATTENTE' ? (
                              <button
                                type="button"
                                onClick={() => handleApprovePaymentCapture(cap)}
                                className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px]"
                              >
                                Valider
                              </button>
                            ) : (
                              <span
                                className={`px-2 py-1 rounded-full font-extrabold text-[10px] ${
                                  cap.status === 'VALIDE' ? 'bg-emerald-100 text-emerald-900' : 'bg-red-100 text-red-900'
                                }`}
                              >
                                {cap.status}
                              </span>
                            ),
                          onView: () =>
                            setViewModal({
                              title: `Paiement ${cap.transactionRef}`,
                              subtitle: `${cap.amount} ${cap.currency} via ${cap.operator}`,
                              imageUrl: cap.screenshotUrl,
                              whatsapp: cap.payerPhone,
                              fields: [
                                { label: 'Client / Payeur', value: `${cap.payerName} (${cap.payerPhone})` },
                                { label: 'Bénéficiaire', value: `${cap.beneficiaryName} (${cap.beneficiaryPhone})` },
                                { label: 'Facture / Réf Cible', value: `${cap.targetType} · ${cap.targetRef}` },
                                { label: 'Statut', value: cap.status },
                                { label: 'Motif rejet', value: cap.rejectionReason || '-' },
                              ],
                              onEdit: () => {
                                setViewModal(null);
                                setEditorTarget({ kind: 'capture', data: { ...cap } });
                              },
                              onCancelItem: () => {
                                setPaymentCaptures(cancelPaymentCapture(cap.id));
                                setViewModal(null);
                              },
                            }),
                          onEdit: () => setEditorTarget({ kind: 'capture', data: { ...cap } }),
                          onCancel: () => {
                            setPaymentCaptures(cancelPaymentCapture(cap.id));
                            setFeedbackMsg({ text: `Paiement ${cap.transactionRef} annulé.` });
                          },
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 3. DETTES 20% */}
        {activeTab === 'debts' && (
          <div className="space-y-4">
            {renderPointLoupeBar('debts', filteredDebts.length)}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Vendeur &amp; Matricule</th>
                  <th className="py-2.5 px-3">Facture &amp; Vente</th>
                  <th className="py-2.5 px-3">Dette 20%</th>
                  <th className="py-2.5 px-3">Écoulé / Statut</th>
                  <th className="py-2.5 px-3 text-center">Rappels</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDebts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucune dette trouvée.
                    </td>
                  </tr>
                ) : (
                  filteredDebts.map((debt) => (
                    <tr key={debt.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <p className="font-black text-[#071A3E]">{debt.vendorName}</p>
                        <p className="text-[10px] text-slate-500 font-mono-num">{debt.vendorMatricule} · {debt.vendorPhone}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-slate-800">{debt.orderNumber}</span>
                        <p className="text-[10px] text-slate-500">Vente : {debt.saleAmountUsd} $</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono-num font-black text-base text-red-700">
                        {debt.debtUsd} $
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {debt.status === 'PAYEE' ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-[10px]">RÉGLÉE ✓</span>
                        ) : debt.hoursElapsed >= 24 || debt.blocked ? (
                          <span className="px-2 py-0.5 rounded-full bg-red-600 text-white font-black text-[10px]">BLOQUÉ 24H</span>
                        ) : (
                          <span className="font-bold text-amber-700">{debt.hoursElapsed}h / 24h</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center font-mono-num font-bold">{debt.reminderCount}</td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {renderRowPowerActions({
                          deleteKind: 'DEBT',
                          id: debt.id,
                          label: debt.orderNumber,
                          extra: (
                            <>
                              {debt.status !== 'PAYEE' && (
                                <button
                                  type="button"
                                  onClick={() => handleSendReminder3h(debt)}
                                  className="px-2 py-1.5 rounded-lg bg-amber-500 text-[#071A3E] font-black text-[11px]"
                                >
                                  Rappel 3h
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleSettleDebt(debt)}
                                className="px-2 py-1.5 rounded-lg bg-emerald-600 text-white font-black text-[11px]"
                              >
                                Solder
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleBlockDebt(debt)}
                                className={`px-2 py-1.5 rounded-lg font-bold text-[11px] ${
                                  debt.blocked ? 'bg-indigo-600 text-white' : 'bg-red-100 text-red-800'
                                }`}
                              >
                                {debt.blocked ? 'Débloquer' : 'Bloquer'}
                              </button>
                            </>
                          ),
                          onView: () =>
                            setViewModal({
                              title: `Dette ${debt.orderNumber}`,
                              subtitle: `${debt.vendorName} (${debt.vendorMatricule})`,
                              whatsapp: debt.vendorPhone,
                              fields: [
                                { label: 'Téléphone Vendeur', value: debt.vendorPhone },
                                { label: 'Montant Vente', value: `${debt.saleAmountUsd} $` },
                                { label: 'Commission 20%', value: `${debt.debtUsd} $` },
                                { label: 'Temps écoulé', value: `${debt.hoursElapsed} heures` },
                                { label: 'Statut', value: `${debt.status} · ${debt.blocked ? 'BLOQUÉ' : 'OUVERT'}` },
                              ],
                              onEdit: () => {
                                setViewModal(null);
                                setEditorTarget({ kind: 'debt', data: { ...debt } });
                              },
                              onCancelItem: () => {
                                setVendorDebts(cancelVendorDebt(debt.id));
                                setViewModal(null);
                              },
                            }),
                          onEdit: () => setEditorTarget({ kind: 'debt', data: { ...debt } }),
                          onCancel: () => {
                            setVendorDebts(cancelVendorDebt(debt.id));
                            setFeedbackMsg({ text: `Dette ${debt.orderNumber} annulée / soldée.` });
                          },
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 4. RÉCLAMATIONS */}
        {activeTab === 'claims' && (
          <div className="space-y-4">
            {renderPointLoupeBar('claims', filteredClaims.length)}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Client Plaignant</th>
                  <th className="py-2.5 px-3">Vendeur / Expert</th>
                  <th className="py-2.5 px-3">Motif &amp; Gravité</th>
                  <th className="py-2.5 px-3">Statut / Délai</th>
                  <th className="py-2.5 px-3 text-center">Plaintes</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucune réclamation trouvée.
                    </td>
                  </tr>
                ) : (
                  filteredClaims.map((claim) => (
                    <tr key={claim.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <p className="font-extrabold text-[#071A3E]">{claim.clientName}</p>
                        <p className="text-[10px] text-slate-500 font-mono-num">{claim.clientPhone}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-black text-[#071A3E]">{claim.vendorName}</p>
                        <p className="text-[10px] text-indigo-800 font-mono-num">{claim.vendorMatricule} · {claim.vendorPhone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-800 line-clamp-2 max-w-[220px]">{claim.reason}</p>
                        <span className={`inline-block mt-0.5 px-2 py-0.2 rounded text-[9.5px] font-black ${claim.severity === 'PETITE' ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-red-900'}`}>
                          {claim.severity} ({claim.deadlineHours}h)
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold text-[10px]">
                          {claim.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-mono-num font-black">{claim.strikesCount} / 3</td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {renderRowPowerActions({
                          deleteKind: 'CLAIM',
                          id: claim.id,
                          label: claim.vendorName,
                          extra: (
                            <>
                              {claim.status !== 'RESOLUE' && claim.status !== 'BAN_DEFINITIF' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleSendSummons(claim)}
                                    className="px-2 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-[11px]"
                                  >
                                    Convoquer
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setResolveClaimTarget(claim);
                                      setResolveMatriculeInput(claim.vendorMatricule);
                                    }}
                                    className="px-2 py-1.5 rounded-lg bg-emerald-600 text-white font-black text-[11px]"
                                  >
                                    Résoudre
                                  </button>
                                </>
                              )}
                              {claim.strikesCount >= 2 && claim.status !== 'BAN_DEFINITIF' && (
                                <button
                                  type="button"
                                  onClick={() => handlePermanentBan(claim)}
                                  className="px-2 py-1.5 rounded-lg bg-red-800 text-white font-black text-[10px]"
                                >
                                  {confirmBanClaimId === claim.id ? 'Confirmer Ban ?' : 'Ban 3e'}
                                </button>
                              )}
                            </>
                          ),
                          onView: () =>
                            setViewModal({
                              title: `Réclamation · ${claim.vendorName}`,
                              subtitle: `Matricule ${claim.vendorMatricule}`,
                              whatsapp: claim.vendorPhone,
                              fields: [
                                { label: 'Client plaignant', value: `${claim.clientName} (${claim.clientPhone})` },
                                { label: 'Vendeur/Expert', value: `${claim.vendorName} (${claim.vendorPhone})` },
                                { label: 'Gravité / Délai', value: `${claim.severity} · ${claim.deadlineHours}h (${claim.hoursElapsed}h écoulées)` },
                                { label: 'Motif', value: claim.reason },
                                { label: 'Plaintes', value: `${claim.strikesCount} / 3` },
                                { label: 'Statut', value: claim.status },
                              ],
                              onEdit: () => {
                                setViewModal(null);
                                setEditorTarget({ kind: 'claim', data: { ...claim } });
                              },
                              onCancelItem: () => {
                                setNayoClaims(cancelNayoClaim(claim.id));
                                setViewModal(null);
                              },
                            }),
                          onEdit: () => setEditorTarget({ kind: 'claim', data: { ...claim } }),
                          onCancel: () => {
                            setNayoClaims(cancelNayoClaim(claim.id));
                            setFeedbackMsg({ text: `Réclamation contre ${claim.vendorName} annulée/résolue.` });
                          },
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 5. MARCHÉ CIEL OUVERT (0% + TABLES + VENDEURS CRUD) */}
        {activeTab === 'ciel-ouvert' && (
          <div className="space-y-5">
            {renderPointLoupeBar('ciel-ouvert', filteredCoVendors.length)}
            {/* BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ] */}
            <div
              className={`p-5 rounded-3xl border-2 transition-all shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 ${
                !cielOuvertSchedule
                  ? 'bg-slate-800 border-slate-600 text-white'
                  : cielOuvertSchedule.enabled
                    ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 border-amber-300 text-[#071A3E]'
                    : 'bg-slate-900 border-red-500/70 text-white'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow ${
                    !cielOuvertSchedule
                      ? 'bg-white/10 text-slate-300 border border-white/20'
                      : cielOuvertSchedule.enabled
                        ? 'bg-[#071A3E] text-[#FFC107] ring-2 ring-amber-300'
                        : 'bg-red-500/20 text-red-400 border border-red-500/40'
                  }`}
                >
                  <Radio className={`w-6 h-6 ${cielOuvertSchedule?.enabled ? 'animate-pulse' : ''}`} />
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-[11px] font-black uppercase px-2.5 py-0.5 rounded-full bg-[#071A3E] text-[#FFC107]">
                      BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ]
                    </span>
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wide ${
                        !cielOuvertSchedule
                          ? 'bg-slate-600 text-white'
                          : cielOuvertSchedule.enabled
                            ? 'bg-emerald-600 text-white'
                            : 'bg-red-600 text-white'
                      }`}
                    >
                      {!cielOuvertSchedule
                        ? '⏳ LECTURE FIRESTORE...'
                        : cielOuvertSchedule.enabled
                          ? '● MARCHÉ ACTIVÉ'
                          : '○ MARCHÉ DÉSACTIVÉ'}
                    </span>
                  </div>
                  <h3 className="font-display font-black text-xl mt-1">
                    {!cielOuvertSchedule
                      ? 'Lecture de l’état réel Firestore (parametres/ciel_ouvert)...'
                      : cielOuvertSchedule.enabled
                        ? cielOuvertSchedule.mode === 'OUVERT'
                          ? 'MARCHÉ CIEL OUVERT : ACTIVÉ — Ouvert en continu (Règle 32)'
                          : 'MARCHÉ CIEL OUVERT : ACTIVÉ — Programmation Automatique en vigueur'
                        : 'MARCHÉ CIEL OUVERT : DÉSACTIVÉ — Marché coupé pour tous les clients'}
                  </h3>
                  <p
                    className={`text-xs mt-0.5 font-bold ${
                      cielOuvertSchedule?.enabled ? 'text-[#071A3E]/90' : 'text-slate-300'
                    }`}
                  >
                    {!cielOuvertSchedule
                      ? 'Patientez pendant la lecture Firestore.'
                      : cielOuvertSchedule.enabled
                        ? cielOuvertSchedule.mode === 'OUVERT'
                          ? 'Mode OUVERT permanent : reste activé à toute heure jusqu’à votre prochain clic explicite (Firestore confirmé).'
                          : `Programmation automatique : ${cielOuvertSchedule.dailyStartTime || '08:00'} → ${cielOuvertSchedule.dailyEndTime || '22:00'} (Kinshasa UTC+1) · Bande dorée et Tables actives`
                        : 'Interrupteur Général Coupé : aucun bandeau, aucun bouton ENTRER chez les clients'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {onOpenSitePage && (
                  <button
                    type="button"
                    onClick={() => onOpenSitePage('ciel-ouvert')}
                    className="px-4 py-3 rounded-2xl bg-white text-[#071A3E] font-black text-xs shadow hover:bg-slate-100"
                  >
                    Ouvrir Page Ciel Ouvert
                  </button>
                )}
                <button
                  type="button"
                  disabled={togglingCo || !cielOuvertSchedule}
                  onClick={() => handleToggleCielOuvert()}
                  className={`min-h-[46px] px-5 py-3 rounded-2xl text-xs font-black shadow-lg flex items-center gap-2 disabled:opacity-60 ${
                    cielOuvertSchedule?.enabled
                      ? 'bg-[#071A3E] text-white hover:bg-black hover:text-red-300'
                      : 'bg-emerald-500 text-[#071A3E] hover:bg-emerald-400'
                  }`}
                >
                  {togglingCo || !cielOuvertSchedule ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : cielOuvertSchedule.enabled ? (
                    <>
                      <Power className="w-4 h-4 text-red-400" />
                      <span>DÉSACTIVER LE MARCHÉ</span>
                    </>
                  ) : (
                    <>
                      <Radio className="w-4 h-4 text-[#071A3E]" />
                      <span>ACTIVER LE MARCHÉ</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* MODIFIER MARCHÉ CIEL OUVERT — PANNEAU COMPLET BOSS */}
            <BossCielOuvertEditor
              defaultExpanded={true}
              onSaved={(nextSchedule) => {
                setCielOuvertSchedule(nextSchedule);
                setCielOuvertState((prev) => ({
                  ...prev,
                  tablePrices: {
                    ...prev.tablePrices,
                    table2h: nextSchedule.formulaPricesUsd?.['2H'] ?? prev.tablePrices.table2h,
                    table6h: nextSchedule.formulaPricesUsd?.['6H'] ?? prev.tablePrices.table6h,
                    table10h: nextSchedule.formulaPricesUsd?.['10H'] ?? prev.tablePrices.table10h,
                    table24h: nextSchedule.formulaPricesUsd?.['24H'] ?? prev.tablePrices.table24h,
                  },
                }));
                setFeedbackMsg({
                  text: `Enregistré pour tout le monde · MODIFIER MARCHÉ CIEL OUVERT (${nextSchedule.mode} · ${nextSchedule.dailyStartTime} → ${nextSchedule.dailyEndTime} Kinshasa · Commission ${nextSchedule.commissionPercent ?? 0}%).`,
                });
              }}
            />

            {/* VALIDATION MANUELLE BOSS DES TABLES & COMMANDES CIEL OUVERT EN ATTENTE */}
            <AdminCielOuvertPendingPaymentsPanel
              onDecisionDone={(text) => setFeedbackMsg({ text })}
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(['2H', '6H', '10H', '24H'] as const).map((fid) => {
                const defaultLims: Record<'2H' | '6H' | '10H' | '24H', {
                  maxPhotos: number;
                  maxVideos: number;
                  maxLiveMinutes: number;
                  liveAllowed?: boolean;
                  bannerIncluded?: boolean;
                  bannerLabel?: string;
                  commissionPercent?: number;
                }> = {
                  '2H': { maxPhotos: 5, maxVideos: 1, maxLiveMinutes: 120 },
                  '6H': { maxPhotos: 15, maxVideos: 3, maxLiveMinutes: 360 },
                  '10H': { maxPhotos: 25, maxVideos: 6, maxLiveMinutes: 600 },
                  '24H': { maxPhotos: 40, maxVideos: 10, maxLiveMinutes: 1440 },
                };
                const lim = cielOuvertSchedule?.formulaLimits?.[fid] || defaultLims[fid];
                const rateUsdToCdf = controls.tauxUSD || 2300;
                const priceUsd =
                  cielOuvertSchedule?.formulaPricesUsd?.[fid] ??
                  (fid === '2H'
                    ? cielOuvertState.tablePrices.table2h
                    : fid === '6H'
                      ? cielOuvertState.tablePrices.table6h
                      : fid === '10H'
                        ? cielOuvertState.tablePrices.table10h
                        : cielOuvertState.tablePrices.table24h);
                const priceCdf = Math.round(Number(priceUsd) * rateUsdToCdf);
                const liveAllowed = lim.liveAllowed !== undefined ? Boolean(lim.liveAllowed) && lim.maxLiveMinutes > 0 : lim.maxLiveMinutes > 0;
                const hrs = Math.round((lim.maxLiveMinutes / 60) * 10) / 10;
                const durationLabel = fid === '2H' ? '2 h' : fid === '6H' ? '6 h' : fid === '10H' ? '10 h' : '24 h';
                const bannerIncluded = lim.bannerIncluded !== undefined ? Boolean(lim.bannerIncluded) : Boolean(cielOuvertSchedule?.bannerText);
                const bannerLabel = bannerIncluded
                  ? (lim.bannerLabel || cielOuvertSchedule?.bannerText || 'MARCHÉ CIEL OUVERT - EN DIRECT')
                  : 'Non inclus';
                const comm = lim.commissionPercent !== undefined ? lim.commissionPercent : (cielOuvertSchedule?.commissionPercent ?? 0);
                return (
                  <div
                    key={fid}
                    className={`p-3.5 rounded-xl border space-y-1 ${fid === '24H' ? 'bg-amber-50 border-amber-200' : 'bg-slate-50 border-slate-200'}`}
                  >
                    <p className={`text-[11px] font-black uppercase ${fid === '24H' ? 'text-amber-900' : 'text-slate-600'}`}>
                      Formule {durationLabel}
                    </p>
                    <p className="font-mono-num font-black text-lg text-[#071A3E]">
                      {priceCdf.toLocaleString('fr-FR')} FC
                    </p>
                    <p className="font-mono-num font-extrabold text-xs text-slate-700">
                      {Number(priceUsd).toLocaleString('fr-FR')} $ USD (1 $ = {rateUsdToCdf.toLocaleString('fr-FR')} FC)
                    </p>
                    <p className={`text-[10.5px] font-semibold ${fid === '24H' ? 'text-amber-800' : 'text-slate-600'}`}>
                      {lim.maxPhotos} photos · {lim.maxVideos} vidéo{lim.maxVideos > 1 ? 's' : ''} · {liveAllowed ? `Live ${hrs}h` : 'Live non inclus'}
                    </p>
                    <p className="text-[10px] font-bold text-slate-600">
                      Bandeau : {bannerIncluded ? `Inclus (${bannerLabel})` : 'Non inclus'} · Comm. : {comm}%
                    </p>
                  </div>
                );
              })}
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Vendeur Live</th>
                  <th className="py-2.5 px-3">Table &amp; Type</th>
                  <th className="py-2.5 px-3">Commune &amp; WhatsApp</th>
                  <th className="py-2.5 px-3 text-center">Statut</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCoVendors.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500 font-semibold">
                      Aucun vendeur Ciel Ouvert trouvé.
                    </td>
                  </tr>
                ) : (
                  filteredCoVendors.map((v) => (
                    <tr key={v.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-black text-[#071A3E]">{v.name}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-amber-800">{v.tableType} ({v.tablePriceUsd} $)</span>
                        <p className="text-[10px] text-slate-500">{v.tradeKind || 'ACHETER'}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="text-slate-700 font-semibold">{v.commune}</p>
                        <p className="font-mono-num text-emerald-700 font-bold">{v.whatsapp}</p>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                            v.status === 'ACTIF'
                              ? 'bg-emerald-100 text-emerald-900'
                              : v.status === 'ANNULE'
                                ? 'bg-red-100 text-red-900'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {v.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {renderRowPowerActions({
                          deleteKind: 'CO_VENDOR',
                          id: v.id,
                          label: v.name,
                          extra:
                            v.status !== 'ACTIF' ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setCielOuvertVendors(upsertCielOuvertVendor({ ...v, status: 'ACTIF' }));
                                  setFeedbackMsg({ text: `Table Ciel Ouvert de ${v.name} activée !` });
                                }}
                                className="px-2 py-1.5 rounded-lg bg-emerald-600 text-white font-black text-[11px]"
                              >
                                Valider
                              </button>
                            ) : undefined,
                          onView: () =>
                            setViewModal({
                              title: v.name,
                              subtitle: `Ciel Ouvert · ${v.tableType} (${v.tablePriceUsd} $)`,
                              imageUrl: v.liveVideoUrl,
                              whatsapp: v.whatsapp,
                              fields: [
                                { label: 'Type', value: v.tradeKind || 'ACHETER' },
                                { label: 'Commune', value: v.commune },
                                { label: 'WhatsApp', value: v.whatsapp },
                                { label: 'Produits', value: v.products.map((p) => `${p.name} (${p.priceUsd} $)`).join(', ') || '-' },
                                { label: 'Statut', value: v.status },
                              ],
                              onEdit: () => {
                                setViewModal(null);
                                setEditorTarget({ kind: 'co-vendor', data: { ...v } });
                              },
                              onCancelItem: () => {
                                setCielOuvertVendors(cancelCielOuvertVendor(v.id));
                                setViewModal(null);
                              },
                            }),
                          onEdit: () => setEditorTarget({ kind: 'co-vendor', data: { ...v } }),
                          onCancel: () => {
                            setCielOuvertVendors(cancelCielOuvertVendor(v.id));
                            setFeedbackMsg({ text: `Vendeur Ciel Ouvert ${v.name} annulé.` });
                          },
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 6. LE CŒUR — CONTRÔLE GLOBAL */}
        {activeTab === 'super-controls' && (
          <form onSubmit={handleSaveControlsSubmit} className="space-y-6">
            {renderPointLoupeBar('super-controls', 12)}

            {/* BLOC SLOGAN DÉFILANT TOUT EN HAUT DE PRIX + TAUX */}
            <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-4 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                    Accueil Public &amp; Image de Marque
                  </p>
                  <h3 className="font-display font-extrabold text-xl text-[#071A3E]">
                    Slogan défilant
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Slogan affiché en boucle continue sur l&apos;accueil public de NAYOPRO. Modifiez et enregistrez sans toucher au code.
                  </p>
                </div>
                <span className="px-3 py-1 rounded-xl bg-teal-50 text-teal-800 border border-teal-200 text-xs font-extrabold">
                  Boucle continue V9
                </span>
              </div>

              <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
                <input
                  type="text"
                  value={founderSloganInput}
                  onChange={(e) => {
                    isEditingFounderSloganRef.current = true;
                    setFounderSloganInput(e.target.value);
                  }}
                  placeholder="L'EXPERTISE SANS FRONTIÈRES"
                  aria-label="Slogan défilant"
                  className="flex-1 rounded-xl border-2 border-slate-300 px-4 py-2.5 text-sm sm:text-base font-bold text-slate-900 focus:outline-none focus:border-[#00C2A8] bg-slate-50 focus:bg-white"
                />
                <button
                  type="button"
                  onClick={() => void handleSaveFounderSlogan()}
                  className="px-6 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] text-[#071A3E] font-black text-sm sm:text-base transition-colors whitespace-nowrap shadow-xs"
                >
                  Enregistrer le slogan
                </button>
              </div>

              {founderSloganSavedNotice && (
                <p className="text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5">
                  ✓ {founderSloganSavedNotice}
                </p>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#071A3E] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-black text-base text-[#FFC107] flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-[#00C2A8]" />
                  Centre de Contrôle Global NAYO PRO (Aucun champ bloqué)
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Modifiez, écrivez ou effacez n&apos;importe quel tarif, taux, commission ou message sur tout le site.
                </p>
              </div>
              <button
                type="submit"
                disabled={savingControls}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] font-black text-xs shrink-0 shadow-md disabled:opacity-60"
              >
                {savingControls ? 'Propagation...' : 'ENREGISTRER & PROPAGER'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
                <h4 className="font-display font-extrabold text-sm text-[#071A3E] border-b pb-2">
                  Tarifs des Abonnements Mensuels (en CDF)
                </h4>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Abonnement Expert (CDF)</label>
                    <input
                      type="number"
                      value={controls.priceExpertCdf}
                      onChange={(e) => setControls({ ...controls, priceExpertCdf: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Abonnement Vendeur (CDF)</label>
                    <input
                      type="number"
                      value={controls.priceVendeurCdf}
                      onChange={(e) => setControls({ ...controls, priceVendeurCdf: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Abonnement Fournisseur (CDF)</label>
                    <input
                      type="number"
                      value={controls.priceFournisseurCdf}
                      onChange={(e) => setControls({ ...controls, priceFournisseurCdf: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Abonnement Entreprise (CDF)</label>
                    <input
                      type="number"
                      value={controls.priceEntrepriseCdf}
                      onChange={(e) => setControls({ ...controls, priceEntrepriseCdf: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
                <h4 className="font-display font-extrabold text-sm text-[#071A3E] border-b pb-2">
                  Tarifs 4 Formules Ciel Ouvert ($) &amp; Taux de Change
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Formule 2H ($)</label>
                    <input
                      type="number"
                      value={controls.cielOuvertPrice2hUsd}
                      onChange={(e) => setControls({ ...controls, cielOuvertPrice2hUsd: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Formule 6H ($)</label>
                    <input
                      type="number"
                      value={controls.cielOuvertPrice6hUsd}
                      onChange={(e) =>
                        setControls({
                          ...controls,
                          cielOuvertPrice6hUsd: Number(e.target.value),
                          cielOuvertPriceHalfDayUsd: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Formule 10H ($)</label>
                    <input
                      type="number"
                      value={controls.cielOuvertPrice10hUsd}
                      onChange={(e) => setControls({ ...controls, cielOuvertPrice10hUsd: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Formule 24H ($)</label>
                    <input
                      type="number"
                      value={controls.cielOuvertPrice24hUsd}
                      onChange={(e) =>
                        setControls({
                          ...controls,
                          cielOuvertPrice24hUsd: Number(e.target.value),
                          cielOuvertPrice1DayUsd: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 pt-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Taux 1 USD (CDF)</label>
                    <input
                      type="number"
                      value={controls.tauxUSD}
                      onChange={(e) => setControls({ ...controls, tauxUSD: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Taux 1 EUR (CDF)</label>
                    <input
                      type="number"
                      value={controls.tauxEUR}
                      onChange={(e) => setControls({ ...controls, tauxEUR: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Commission (%)</label>
                    <input
                      type="number"
                      value={controls.commissionPercent}
                      onChange={(e) => setControls({ ...controls, commissionPercent: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
              <h4 className="font-display font-extrabold text-sm text-[#071A3E] border-b pb-2">
                Messages Automatiques &amp; Textes de Protection NAYO PRO
              </h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Modèle de Rappel Automatique de Dette 20%</label>
                  <textarea
                    rows={2}
                    value={controls.reminderNoticeTemplate}
                    onChange={(e) => setControls({ ...controls, reminderNoticeTemplate: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Notice de Protection &amp; Paiement</label>
                  <textarea
                    rows={2}
                    value={controls.protectionNoticeText}
                    onChange={(e) => setControls({ ...controls, protectionNoticeText: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
              <h4 className="font-display font-extrabold text-sm text-[#071A3E] border-b pb-2 flex items-center justify-between">
                <span>GÉRER LES LANGUES AFFICHÉES À L&apos;ENTRÉE (Boss Exclusif)</span>
                <span className="text-xs font-mono text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded">Actif</span>
              </h4>
              <p className="text-xs text-slate-500">
                Le Boss peut ajouter, supprimer ou réorganiser les langues affichées à l&apos;entrée du site (Français + English + [ + ]). Le bouton [ + ] reste toujours à la fin.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {['Français', 'English', ...customLanguages.map(l => l.name)].map((langName, idx) => (
                  <div key={langName} className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-800 border border-slate-200">
                    <span>{idx === 0 ? '🇫🇷' : idx === 1 ? '🇬🇧' : '🌐'}</span>
                    <span>{langName}</span>
                    {idx > 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = customLanguages.find(l => l.name === langName);
                          if (target) removeCustomLanguage(target.code);
                        }}
                        className="text-red-500 hover:text-red-700 font-black ml-1"
                      >
                        ×
                      </button>
                    )}
                  </div>
                ))}
                <div className="px-3 py-1.5 rounded-xl bg-dashed border border-[#1490A8] text-xs font-black text-[#1490A8]">
                  [ + ] Autres (Toujours à la fin)
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  placeholder="Code (ex: zh, pt, es, ar)..."
                  id="new-lang-code"
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                />
                <input
                  type="text"
                  placeholder="Nom (ex: Chinois Mandarin)..."
                  id="new-lang-name"
                  className="px-3 py-2 rounded-xl border border-slate-300 text-xs font-bold"
                />
                <button
                  type="button"
                  onClick={() => {
                    const codeEl = document.getElementById('new-lang-code') as HTMLInputElement;
                    const nameEl = document.getElementById('new-lang-name') as HTMLInputElement;
                    if (codeEl?.value && nameEl?.value) {
                      addCustomLanguage({
                        code: codeEl.value.trim().toLowerCase(),
                        name: nameEl.value.trim(),
                        flag: '🌐',
                      });
                      codeEl.value = '';
                      nameEl.value = '';
                    }
                  }}
                  className="px-4 py-2 rounded-xl bg-[#1490A8] text-white text-xs font-bold shadow-xs hover:opacity-90"
                >
                  + Ajouter une langue
                </button>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingControls}
                className="px-6 py-3 rounded-2xl bg-[#071A3E] hover:bg-slate-900 text-[#FFC107] font-black text-sm shadow-xl flex items-center gap-2 disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-[#00C2A8]" />
                <span>ENREGISTRER &amp; METTRE À JOUR TOUT LE SITE</span>
              </button>
            </div>
          </form>
        )}

        {/* 7. EXPERTS */}
        {activeTab === 'experts' && (
          <div className="space-y-4">
            {renderPointLoupeBar('experts', filteredExperts.length)}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Expert</th>
                  <th className="py-2.5 px-3">Domaine / Métier</th>
                  <th className="py-2.5 px-3">Tarif &amp; Statut</th>
                  <th className="py-2.5 px-3">Date &amp; Ville</th>
                  <th className="py-2.5 px-3">WhatsApp</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredExperts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucun expert trouvé.
                    </td>
                  </tr>
                ) : (
                  filteredExperts.map((exp) => {
                    const wa = exp.whatsapp || exp.phone || '';
                    return (
                      <tr key={exp.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-3 font-black text-[#071A3E]">{exp.name}</td>
                        <td className="py-3 px-3 font-bold text-indigo-800">{exp.profession}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-bold text-[#071A3E]">{exp.priceLabel || 'Sur devis'}</span>
                          <span
                            className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-black ${
                              exp.subscriptionStatus === 'ACTIF' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {exp.subscriptionStatus}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          {formatExactDate(exp.createdAt)} · {exp.commune || exp.province || 'Kinshasa'}
                        </td>
                        <td className="py-3 px-3 font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                          {wa ? formatWhatsappDisplay(wa) : '-'}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          {renderRowPowerActions({
                            deleteKind: 'EXPERT',
                            id: exp.id,
                            label: exp.name,
                            onView: () =>
                              setViewModal({
                                title: exp.name,
                                subtitle: `${exp.profession} · ${exp.matricule || exp.id}`,
                                imageUrl: exp.avatarDataUrl,
                                whatsapp: wa,
                                fields: [
                                  { label: 'Métier', value: exp.profession },
                                  { label: 'Téléphone / WhatsApp', value: wa || '-' },
                                  { label: 'Tarif', value: exp.priceLabel || 'Sur devis' },
                                  { label: 'Localisation', value: `${exp.province || 'Kinshasa'} · ${exp.commune}` },
                                  { label: 'Statut', value: exp.subscriptionStatus },
                                  { label: 'Description', value: exp.description || '-' },
                                ],
                                onEdit: () => {
                                  setViewModal(null);
                                  setEditorTarget({ kind: 'expert', data: { ...exp } });
                                },
                                onCancelItem: () => {
                                  setExperts((prev) =>
                                    prev.map((p) => (p.id === exp.id ? { ...p, subscriptionStatus: 'SUSPENDU' } : p))
                                  );
                                  setViewModal(null);
                                },
                              }),
                            onEdit: () => setEditorTarget({ kind: 'expert', data: { ...exp } }),
                            onCancel: () => {
                              const nextExp: ExpertProfile = { ...exp, subscriptionStatus: 'SUSPENDU' };
                              setExperts((prev) => prev.map((p) => (p.id === exp.id ? nextExp : p)));
                              void publishProviderAndSubscriberOnline(nextExp, { requireGoogleAuth: false }).catch(() => {});
                              void api.adminProviderAction(exp.id, 'SUSPENDRE').catch(() => {});
                              setFeedbackMsg({ text: `Expert ${exp.name} suspendu / désactivé.` });
                            },
                            extra: (
                              <button
                                type="button"
                                onClick={() => {
                                  const activating = exp.subscriptionStatus !== 'ACTIF';
                                  const nextExp: ExpertProfile = {
                                    ...exp,
                                    subscriptionStatus: activating ? 'ACTIF' : 'INACTIF',
                                    verified: activating ? true : exp.verified,
                                  };
                                  setExperts((prev) => prev.map((p) => (p.id === exp.id ? nextExp : p)));
                                  void publishProviderAndSubscriberOnline(nextExp, { requireGoogleAuth: false }).catch(() => {});
                                  void api.adminProviderAction(exp.id, activating ? 'ACTIVER' : 'DESACTIVER').catch(() => {});
                                  setFeedbackMsg({ text: `Expert ${exp.name} ${activating ? 'validé et activé' : 'désactivé'}.` });
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-black ${
                                  exp.subscriptionStatus === 'ACTIF'
                                    ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                              >
                                {exp.subscriptionStatus === 'ACTIF' ? 'Désactiver' : 'Approuver'}
                              </button>
                            ),
                          })}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 8, 9, 10 : CLIENTS / VENDEURS / FOURNISSEURS */}
        {(activeTab === 'clients' || activeTab === 'sellers' || activeTab === 'suppliers') && (() => {
          const list =
            activeTab === 'clients'
              ? filteredClients
              : activeTab === 'sellers'
                ? filteredSellers
                : filteredSuppliers;
          const emptyMsg =
            activeTab === 'clients'
              ? 'Aucun client trouvé.'
              : activeTab === 'sellers'
                ? 'Aucun vendeur trouvé.'
                : 'Aucun fournisseur trouvé.';
          return (
            <div className="space-y-4">
              {renderPointLoupeBar(activeTab, list.length)}
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                    <th className="py-2.5 pr-3">Nom / Entreprise</th>
                    <th className="py-2.5 px-3">Rôle &amp; Matricule</th>
                    <th className="py-2.5 px-3">Catégorie / Activité</th>
                    <th className="py-2.5 px-3">Téléphone &amp; Commune</th>
                    <th className="py-2.5 px-3 text-center">Statut</th>
                    <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                        {emptyMsg}
                      </td>
                    </tr>
                  ) : (
                    list.map((acc) => (
                      <tr key={acc.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-3 font-black text-[#071A3E]">{acc.name}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] font-black text-[10px]">
                            {acc.matricule}
                          </span>
                          <p className="text-[10px] font-bold text-slate-600 mt-0.5">{acc.roleType}</p>
                        </td>
                        <td className="py-3 px-3 text-slate-700 font-semibold">{acc.category}</td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <p className="font-mono-num font-bold text-emerald-700">{acc.phone}</p>
                          <p className="text-[10px] text-slate-500">{acc.province} · {acc.commune}</p>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                              acc.status === 'ACTIF'
                                ? 'bg-emerald-100 text-emerald-900'
                                : acc.status === 'ANNULÉ' || acc.status === 'BLOQUÉ'
                                  ? 'bg-red-100 text-red-900'
                                  : 'bg-amber-100 text-amber-900'
                            }`}
                          >
                            {acc.status}
                          </span>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          {renderRowPowerActions({
                            deleteKind: 'ACCOUNT',
                            id: acc.id,
                            label: acc.name,
                            onView: () =>
                              setViewModal({
                                title: acc.name,
                                subtitle: `${acc.roleType} · ${acc.matricule}`,
                                whatsapp: acc.phone,
                                fields: [
                                  { label: 'Téléphone / WhatsApp', value: acc.phone },
                                  { label: 'Email', value: acc.email || '-' },
                                  { label: 'Catégorie', value: acc.category },
                                  { label: 'Localisation', value: `${acc.province} · ${acc.commune} (${acc.address || '-'})` },
                                  { label: 'Code Secret', value: acc.secretCode },
                                  { label: 'Wallet NAYO PRO', value: acc.walletActivated ? 'Activé' : 'Non activé' },
                                  { label: 'Statut', value: acc.status },
                                ],
                                onEdit: () => {
                                  setViewModal(null);
                                  setEditorTarget({ kind: 'account', roleLabel: acc.roleType, data: { ...acc } });
                                },
                                onCancelItem: () => {
                                  setAdminAccounts(cancelAdminRegisteredAccount(acc.id));
                                  setViewModal(null);
                                },
                              }),
                            onEdit: () => setEditorTarget({ kind: 'account', roleLabel: acc.roleType, data: { ...acc } }),
                            onCancel: () => {
                              setAdminAccounts(cancelAdminRegisteredAccount(acc.id));
                              if (users.some((u) => u.id === acc.id)) {
                                void api.adminBlockUser(acc.id, 'BLOCK', 'Bloqué par Administrateur').catch(() => {});
                              }
                              setFeedbackMsg({ text: `Compte ${acc.name} annulé / bloqué.` });
                            },
                            extra: (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextStatus: AdminRegisteredAccount['status'] =
                                    acc.status === 'ACTIF' ? 'BLOQUÉ' : 'ACTIF';
                                  setAdminAccounts(upsertAdminRegisteredAccount({ ...acc, status: nextStatus }));
                                  if (users.some((u) => u.id === acc.id)) {
                                    if (nextStatus === 'ACTIF') {
                                      void api.adminActivateUser(acc.id).catch(() => {});
                                    } else {
                                      void api.adminBlockUser(acc.id, 'BLOCK', 'Bloqué par Administrateur').catch(() => {});
                                    }
                                  }
                                  setFeedbackMsg({
                                    text: `Compte ${acc.name} ${nextStatus === 'ACTIF' ? 'activé / débloqué' : 'bloqué'}.`,
                                  });
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-black ${
                                  acc.status === 'ACTIF'
                                    ? 'bg-orange-100 hover:bg-orange-200 text-orange-950'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                              >
                                {acc.status === 'ACTIF' ? 'Bloquer' : 'Activer'}
                              </button>
                            ),
                          })}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}

        {/* 11. PRODUITS DU MARCHÉ */}
        {activeTab === 'products' && (
          <div className="space-y-4">
            {renderPointLoupeBar('products', filteredProducts.length)}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Produit</th>
                  <th className="py-2.5 px-3">Vendeur / Dépôt</th>
                  <th className="py-2.5 px-3">Prix</th>
                  <th className="py-2.5 px-3">Date &amp; Ville</th>
                  <th className="py-2.5 px-3">WhatsApp</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucun produit trouvé dans le Marché.
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const wa = p.whatsapp || p.sellerPhone || '';
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-3 font-black text-[#071A3E]">{p.name}</td>
                        <td className="py-3 px-3 font-bold text-slate-700">{p.supplier || '-'}</td>
                        <td className="py-3 px-3 font-mono-num font-black text-amber-700 whitespace-nowrap">
                          {p.priceCdf ? `${formatSpaced(p.priceCdf)} CDF` : '-'}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          {formatExactDate(p.createdAt)} · {p.commune || p.province || 'Kinshasa'}
                        </td>
                        <td className="py-3 px-3 font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                          {wa ? formatWhatsappDisplay(wa) : '-'}
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          {renderRowPowerActions({
                            deleteKind: 'PRODUCT',
                            id: p.id,
                            label: p.name,
                            onView: () =>
                              setViewModal({
                                title: p.name,
                                subtitle: `${p.category} · ${p.supplier}`,
                                imageUrl: p.photoDataUrl || p.photoUrl,
                                whatsapp: wa,
                                fields: [
                                  { label: 'Prix', value: `${formatSpaced(p.priceCdf)} CDF / ${p.unit}` },
                                  { label: 'Vendeur / Dépôt', value: p.supplier },
                                  { label: 'Localisation', value: `${p.province || 'Kinshasa'} · ${p.commune}` },
                                  { label: 'En stock', value: p.inStock ? 'Oui' : 'Hors stock / Annulé' },
                                  { label: 'Description', value: p.description || '-' },
                                ],
                                onEdit: () => {
                                  setViewModal(null);
                                  setEditorTarget({ kind: 'product', data: { ...p } });
                                },
                                onCancelItem: () => {
                                  setProducts((prev) => prev.map((it) => (it.id === p.id ? { ...it, inStock: false } : it)));
                                  setViewModal(null);
                                },
                              }),
                            onEdit: () => setEditorTarget({ kind: 'product', data: { ...p } }),
                            onCancel: () => {
                              const nextMat = { ...p, inStock: false };
                              setProducts((prev) => prev.map((it) => (it.id === p.id ? nextMat : it)));
                              void publishMaterialOnline(nextMat, { requireGoogleAuth: false }).catch(() => {});
                              void api.adminUpdateMaterial(p.id, { inStock: false }).catch(() => {});
                              setFeedbackMsg({ text: `Produit ${p.name} retiré du stock.` });
                            },
                            extra: (
                              <button
                                type="button"
                                onClick={() => {
                                  const nextStock = !p.inStock;
                                  const nextMat = { ...p, inStock: nextStock };
                                  setProducts((prev) => prev.map((it) => (it.id === p.id ? nextMat : it)));
                                  void publishMaterialOnline(nextMat, { requireGoogleAuth: false }).catch(() => {});
                                  void api.adminUpdateMaterial(p.id, { inStock: nextStock }).catch(() => {});
                                  setFeedbackMsg({ text: `Produit ${p.name} ${nextStock ? 'activé en stock' : 'désactivé'}.` });
                                }}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-black ${
                                  p.inStock
                                    ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                }`}
                              >
                                {p.inStock ? 'Désactiver' : 'Activer'}
                              </button>
                            ),
                          })}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 12. COMMANDES */}
        {activeTab === 'orders' && (
          <div className="space-y-4">
            {renderPointLoupeBar('orders', filteredOrders.length)}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">N° Commande</th>
                  <th className="py-2.5 px-3">Client</th>
                  <th className="py-2.5 px-3">Produit &amp; Vendeur</th>
                  <th className="py-2.5 px-3">Montant</th>
                  <th className="py-2.5 px-3 text-center">Statut</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucune commande trouvée.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-mono-num font-black text-[#071A3E]">{ord.orderNumber}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-extrabold text-[#071A3E]">{ord.clientName}</p>
                        <p className="text-[10px] font-mono-num text-slate-500">{ord.clientPhone}</p>
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold text-slate-800">{ord.itemName} (×{ord.quantity})</p>
                        <p className="text-[10px] text-slate-500">{ord.vendorName} · {ord.paymentMode}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono-num font-black text-emerald-800">
                        {ord.amountUsd} $ ({formatSpaced(ord.amountCdf)} CDF)
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full font-black text-[10px] ${
                            ord.status === 'LIVRÉE' || ord.status === 'CONFIRMÉE'
                              ? 'bg-emerald-100 text-emerald-900'
                              : ord.status === 'ANNULÉE'
                                ? 'bg-red-100 text-red-900'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {renderRowPowerActions({
                          deleteKind: 'ORDER',
                          id: ord.id,
                          label: ord.orderNumber,
                          onView: () =>
                            setViewModal({
                              title: `Commande ${ord.orderNumber}`,
                              subtitle: `${ord.itemName} · ${ord.paymentMode}`,
                              whatsapp: ord.clientPhone,
                              fields: [
                                { label: 'Client', value: `${ord.clientName} (${ord.clientPhone})` },
                                { label: 'Vendeur', value: `${ord.vendorName} (${ord.vendorPhone})` },
                                { label: 'Quantité', value: String(ord.quantity) },
                                { label: 'Montant', value: `${ord.amountUsd} $ (${formatSpaced(ord.amountCdf)} CDF)` },
                                { label: 'Statut', value: ord.status },
                                { label: 'Note', value: ord.note || '-' },
                              ],
                              onEdit: () => {
                                setViewModal(null);
                                setEditorTarget({ kind: 'order', data: { ...ord } });
                              },
                              onCancelItem: () => {
                                setAdminOrders(cancelAdminOrder(ord.id));
                                setViewModal(null);
                              },
                            }),
                          onEdit: () => setEditorTarget({ kind: 'order', data: { ...ord } }),
                          onCancel: () => {
                            setAdminOrders(cancelAdminOrder(ord.id));
                            setFeedbackMsg({ text: `Commande ${ord.orderNumber} annulée.` });
                          },
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* 13 & 14 : NAYO PRO TV / VIDÉOS & TOUTES LES PUBS */}
        {(activeTab === 'videos' || activeTab === 'pubs') && (() => {
          const list = activeTab === 'videos' ? filteredVideos : filteredAds;
          return (
            <div className="space-y-4">
              {renderPointLoupeBar(activeTab, list.length)}

              {activeTab === 'videos' && (
                <div className="p-4 rounded-2xl bg-[#071A3E] text-white space-y-3 border border-slate-700">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h4 className="font-display font-black text-sm text-[#FFC107] flex items-center gap-2">
                        <Moon className="w-4 h-4 text-[#00C2A8]" />
                        Contrôle NAYO PRO TV &amp; Veille (Fond Bleu Nuit)
                      </h4>
                      <p className="text-[11px] text-slate-300">
                        Modifiez le bandeau TV en direct ou lancez l&apos;aperçu NAYO PRO TV maintenant.
                      </p>
                    </div>
                    {onOpenStandbyTv && (
                      <button
                        type="button"
                        onClick={onOpenStandbyTv}
                        className="px-4 py-2 rounded-xl bg-[#FFC107] text-[#071A3E] font-black text-xs"
                      >
                        Ouvrir NAYO PRO TV
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-xs">
                    <input
                      type="text"
                      value={tvConfig.headline}
                      onChange={(e) => setTvConfig({ ...tvConfig, headline: e.target.value })}
                      placeholder="Titre principal NAYO PRO TV"
                      className="rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-white placeholder:text-slate-300"
                    />
                    <input
                      type="text"
                      value={tvConfig.tickerText}
                      onChange={(e) => {
                        isEditingTvConfigRef.current = true;
                        setTvConfig({ ...tvConfig, tickerText: e.target.value });
                      }}
                      placeholder="Texte bandeau défilant TV"
                      className="rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-white placeholder:text-slate-300"
                    />
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={10}
                        max={3600}
                        value={tvConfig.standbySeconds}
                        onChange={(e) => {
                          isEditingTvConfigRef.current = true;
                          setTvConfig({ ...tvConfig, standbySeconds: Number(e.target.value) || 30 });
                        }}
                        className="w-24 rounded-xl bg-white/10 border border-white/20 px-3 py-2 text-white font-mono-num"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const clamped = Math.min(3600, Math.max(10, Math.round(Number(tvConfig.standbySeconds) || 30)));
                          try {
                            const res = await api.updateR32Setting('maintenance_standby', {
                              temps_veille_secondes: clamped,
                              tvConfig: {
                                headline: tvConfig.headline,
                                tickerText: tvConfig.tickerText,
                                standbySeconds: clamped,
                                autoPlayVideos: tvConfig.autoPlayVideos,
                                showSubscriptionsBar: tvConfig.showSubscriptionsBar,
                              },
                            });
                            const okMsg = formatR32SuccessMessage('Réglages NAYO PRO TV', res);
                            isEditingTvConfigRef.current = false;
                            setTvConfig(saveNayoTvConfig({ ...tvConfig, standbySeconds: clamped }));
                            setFeedbackMsg({ text: okMsg });
                            onDataChanged?.();
                          } catch (err) {
                            setFeedbackMsg({
                              text: err instanceof Error ? err.message : 'Échec sauvegarde TV dans Firestore.',
                              isError: true,
                            });
                          }
                        }}
                        className="flex-1 py-2 px-3 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs"
                      >
                        Enregistrer TV
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                    <th className="py-2.5 pr-3">Vidéo / Publicité</th>
                    <th className="py-2.5 px-3">Publié par</th>
                    <th className="py-2.5 px-3">Date &amp; WhatsApp</th>
                    <th className="py-2.5 px-3 text-center">Vues</th>
                    <th className="py-2.5 px-3 text-center">WA / VOIR</th>
                    <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {list.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                        Aucune vidéo ou publicité trouvée.
                      </td>
                    </tr>
                  ) : (
                    list.map((ad) => {
                      const exactViews = getAdExactViews(ad);
                      const waClicks = getAdExactWhatsappClicks(ad);
                      const voirClicks = getAdExactVoirClicks(ad);
                      const waRaw = getAdWhatsapp(ad);
                      const hasVideo = isVideoBillboardAd(ad);
                      return (
                        <tr key={ad.id} className="hover:bg-slate-50/80">
                          <td className="py-3 pr-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-12 h-10 rounded-lg bg-[#071A3E] text-white flex items-center justify-center shrink-0 overflow-hidden border border-slate-200">
                                {hasVideo ? (
                                  <Video className="w-5 h-5 text-[#FFC107]" />
                                ) : (
                                  <img
                                    src={ad.imageUrls?.[0] || ad.imageUrl || ad.photoDataUrl || DEFAULT_NAYO_AD_IMAGE}
                                    alt={ad.title}
                                    onError={(e) => {
                                      if (e.currentTarget.src !== DEFAULT_NAYO_AD_IMAGE) {
                                        e.currentTarget.src = DEFAULT_NAYO_AD_IMAGE;
                                      }
                                    }}
                                    className="w-full h-full object-cover"
                                  />
                                )}
                              </div>
                              <div className="min-w-0">
                                <p className="font-black text-[#071A3E] truncate max-w-[200px]">{ad.title || 'Sans titre'}</p>
                                <span
                                  className={`px-1.5 py-0.5 rounded font-bold text-[10px] ${
                                    ad.status === 'ACTIVE' ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {hasVideo ? 'VIDÉO TV' : 'PHOTO'} · {ad.status || 'ACTIVE'}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 font-extrabold text-slate-800 whitespace-nowrap">{getAdAuthorName(ad)}</td>
                          <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                            <div>{formatExactDate(ad.createdAt)}</div>
                            {hasCardPhone(waRaw) && (
                              <a
                                href={buildCardWhatsappUrl(waRaw, 'Bonjour, je vous contacte depuis NAYOPRO.')}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[11px] font-mono-num font-bold text-emerald-700 hover:underline inline-flex items-center gap-1 mt-0.5"
                              >
                                <MessageCircle className="w-3 h-3" />
                                <span>{formatWhatsappDisplay(waRaw)}</span>
                              </a>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-mono-num font-black text-[#071A3E] text-sm">
                            {formatSpaced(exactViews)}
                          </td>
                          <td className="py-3 px-3 text-center text-[11px] font-bold text-slate-700">
                            <span className="text-emerald-700">{formatSpaced(waClicks)} WA</span> /{' '}
                            <span className="text-indigo-700">{formatSpaced(voirClicks)} VOIR</span>
                          </td>
                          <td className="py-3 pl-3 text-right whitespace-nowrap">
                            {renderRowPowerActions({
                              deleteKind: 'AD',
                              id: ad.id,
                              label: ad.title,
                              adObj: ad,
                              onView: () =>
                                setViewModal({
                                  title: ad.title || 'Publicité',
                                  subtitle: getAdAuthorName(ad),
                                  imageUrl: ad.imageUrls?.[0] || ad.imageUrl || ad.photoDataUrl,
                                  whatsapp: waRaw,
                                  fields: [
                                    { label: 'Statut', value: ad.status || 'ACTIVE' },
                                    { label: 'Vues', value: formatSpaced(exactViews) },
                                    { label: 'Prix affiché', value: ad.priceLabel || '-' },
                                    { label: 'Description', value: ad.description || '-' },
                                    { label: 'Lien vidéo', value: ad.videoUrl || '-' },
                                  ],
                                  onEdit: () => {
                                    setViewModal(null);
                                    setEditorTarget({ kind: 'ad', data: { ...ad } });
                                  },
                                }),
                              onEdit: () => setEditorTarget({ kind: 'ad', data: { ...ad } }),
                              extra: /ATTENTE|PENDING|BROUILLON/i.test(String(ad.status || '')) ? (
                                <div className="inline-flex gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = await api.adminAdAction(ad.id, 'ACTIVER', ad);
                                        const okMsg = formatR32SuccessMessage(`Publicité « ${ad.title} » approuvée`, res);
                                        setFeedbackMsg({ text: okMsg });
                                        onDataChanged?.();
                                      } catch (err) {
                                        setFeedbackMsg({ text: err instanceof Error ? err.message : 'Échec approbation pub.', isError: true });
                                      }
                                    }}
                                    className="px-2 py-1.5 rounded-lg text-[11px] font-black bg-emerald-600 hover:bg-emerald-700 text-white"
                                  >
                                    Approuver
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = await api.adminAdAction(ad.id, 'REFUSER', ad);
                                        const okMsg = formatR32SuccessMessage(`Publicité « ${ad.title} » refusée`, res);
                                        setFeedbackMsg({ text: okMsg });
                                        onDataChanged?.();
                                      } catch (err) {
                                        setFeedbackMsg({ text: err instanceof Error ? err.message : 'Échec refus pub.', isError: true });
                                      }
                                    }}
                                    className="px-2 py-1.5 rounded-lg text-[11px] font-black bg-red-600 hover:bg-red-700 text-white"
                                  >
                                    Refuser
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextActive = ad.status !== 'ACTIVE';
                                    try {
                                      const res = await api.adminAdAction(ad.id, nextActive ? 'ACTIVER' : 'PAUSER', ad);
                                      const okMsg = formatR32SuccessMessage(
                                        `Publicité « ${ad.title} » ${nextActive ? 'activée' : 'mise en pause'}`,
                                        res
                                      );
                                      setFeedbackMsg({ text: okMsg });
                                      onDataChanged?.();
                                    } catch (err) {
                                      setFeedbackMsg({ text: err instanceof Error ? err.message : 'Échec mise à jour pub.', isError: true });
                                    }
                                  }}
                                  className={`px-2 py-1.5 rounded-lg text-[11px] font-black ${
                                    ad.status === 'ACTIVE'
                                      ? 'bg-slate-200 hover:bg-slate-300 text-slate-800'
                                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                  }`}
                                >
                                  {ad.status === 'ACTIVE' ? 'Désactiver' : ad.status === 'EN PAUSE' ? 'Activer' : 'Approuver'}
                                </button>
                              ),
                            })}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          );
        })()}

        {/* 15. CVs */}
        {activeTab === 'cvs' && (
          <div className="space-y-4">
            {renderPointLoupeBar('cvs', filteredCvs.length)}
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Candidat</th>
                  <th className="py-2.5 px-3">Métier visé</th>
                  <th className="py-2.5 px-3">Expérience</th>
                  <th className="py-2.5 px-3">Date &amp; Ville</th>
                  <th className="py-2.5 px-3">WhatsApp</th>
                  <th className="py-2.5 pl-3 text-right">Plein Pouvoir Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCvs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucun CV trouvé.
                    </td>
                  </tr>
                ) : (
                  filteredCvs.map((cv) => (
                    <tr key={cv.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-black text-[#071A3E]">{cv.nom}</td>
                      <td className="py-3 px-3 font-bold text-sky-800">{cv.metier}</td>
                      <td className="py-3 px-3 text-slate-700">{cv.experience || '-'}</td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                        {formatExactDate(cv.createdAt)} · {cv.ville || 'Kinshasa'}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                        {cv.whatsapp ? formatWhatsappDisplay(cv.whatsapp) : '-'}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {renderRowPowerActions({
                          deleteKind: 'CV',
                          id: cv.id,
                          label: cv.nom,
                          onView: () =>
                            setViewModal({
                              title: cv.nom,
                              subtitle: `Candidat · ${cv.metier}`,
                              imageUrl: cv.photoUrl,
                              whatsapp: cv.whatsapp,
                              fields: [
                                { label: 'Métier visé', value: cv.metier },
                                { label: 'Expérience', value: cv.experience || '-' },
                                { label: 'Ville', value: cv.ville || 'Kinshasa' },
                                { label: 'WhatsApp', value: cv.whatsapp || '-' },
                                { label: 'Description', value: cv.description || '-' },
                              ],
                              onEdit: () => {
                                setViewModal(null);
                                setEditorTarget({ kind: 'cv', data: { ...cv } });
                              },
                            }),
                          onEdit: () => setEditorTarget({ kind: 'cv', data: { ...cv } }),
                        })}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* STAFF & BOSS FULL POWER PANEL */}
        {activeTab === 'staff-boss' && (
          <div className="space-y-4">
            <AdminStaffAndBossPanel
              ads={ads}
              users={users}
              providers={providers}
              cvs={cvs}
              onBossAction={() => {}}
            />
          </div>
        )}
      </div>

      {/* MODAL VOIR DÉTAILS COMPLETS */}
      {viewModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border-2 border-[#071A3E] my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-display font-black text-lg text-[#071A3E]">{viewModal.title}</h3>
                {viewModal.subtitle && <p className="text-xs font-bold text-[#00C2A8]">{viewModal.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => setViewModal(null)}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            {viewModal.imageUrl && (
              <div className="rounded-2xl overflow-hidden bg-slate-100 max-h-56 flex items-center justify-center">
                <img src={viewModal.imageUrl} alt={viewModal.title} className="w-full h-56 object-contain" />
              </div>
            )}
            <div className="space-y-2 text-xs">
              {viewModal.fields.map((f) => (
                <div key={f.label} className="flex flex-col sm:flex-row sm:justify-between gap-1 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="font-bold text-slate-500">{f.label}</span>
                  <span className="font-black text-[#071A3E] sm:text-right break-words">{f.value}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-slate-100">
              {hasCardPhone(viewModal.whatsapp) && (
                <a
                  href={buildCardWhatsappUrl(viewModal.whatsapp, 'Bonjour depuis Admin NAYOPRO.')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  <span>WhatsApp</span>
                </a>
              )}
              {viewModal.onCancelItem && (
                <button
                  type="button"
                  onClick={viewModal.onCancelItem}
                  className="px-3.5 py-2 rounded-xl bg-amber-100 text-amber-900 text-xs font-black"
                >
                  Annuler l&apos;élément
                </button>
              )}
              {viewModal.onEdit && (
                <button
                  type="button"
                  onClick={viewModal.onEdit}
                  className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Modifier</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setViewModal(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL PLEIN POUVOIR : ÉCRIRE / MODIFIER / AJOUTER TOUS CHAMPS DÉBLOQUÉS */}
      {editorTarget && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleSaveEditor}
            className="bg-white rounded-3xl max-w-xl w-full p-6 space-y-4 shadow-2xl border-2 border-[#071A3E] text-xs my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#071A3E] text-[10px] font-black uppercase">
                  PLEIN POUVOIR ADMIN · TOUS CHAMPS MODIFIABLES
                </span>
                <h3 className="font-display font-black text-base text-[#071A3E] mt-1">
                  {editorTarget.isNew ? 'Écrire / Ajouter un nouvel élément' : 'Modifier / Écrire les informations'}
                </h3>
              </div>
              <button type="button" onClick={() => setEditorTarget(null)} className="p-1.5 rounded-full bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {editorTarget.kind === 'kyc' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.fullName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, fullName: e.target.value } })}
                  placeholder="Nom complet / Entreprise *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.phone}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, phone: e.target.value } })}
                  placeholder="Téléphone / Wallet *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={editorTarget.data.role}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, role: e.target.value as KycSubmission['role'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="VENDEUR">VENDEUR</option>
                  <option value="FOURNISSEUR">FOURNISSEUR</option>
                  <option value="EXPERT">EXPERT</option>
                  <option value="ENTREPRISE">ENTREPRISE</option>
                  <option value="CLIENT">CLIENT</option>
                </select>
                <input
                  type="text"
                  value={editorTarget.data.matricule}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, matricule: e.target.value } })}
                  placeholder="Matricule"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editorTarget.data.tradeProfession || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, tradeProfession: e.target.value } })}
                  placeholder="Métier / Activité"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editorTarget.data.commune}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, commune: e.target.value } })}
                  placeholder="Commune"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editorTarget.data.status}
                  onChange={(e) =>
                    setEditorTarget({
                      ...editorTarget,
                      data: {
                        ...editorTarget.data,
                        status: e.target.value as KycSubmission['status'],
                        isWalletActivated: e.target.value === 'VALIDE',
                      },
                    })
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="VALIDE">VALIDE (Wallet Actif)</option>
                  <option value="EN_ATTENTE">EN ATTENTE</option>
                  <option value="REJETE">REJETÉ / ANNULÉ</option>
                </select>
                <input
                  type="text"
                  value={editorTarget.data.addressExact || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, addressExact: e.target.value } })}
                  placeholder="Adresse exacte"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            )}

            {editorTarget.kind === 'capture' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.payerName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, payerName: e.target.value } })}
                  placeholder="Nom Payeur *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.payerPhone}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, payerPhone: e.target.value } })}
                  placeholder="Téléphone Payeur *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="number"
                  value={editorTarget.data.amount}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, amount: Number(e.target.value) } })}
                  placeholder="Montant"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
                <select
                  value={editorTarget.data.currency}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, currency: e.target.value as 'USD' | 'CDF' } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="USD">USD ($)</option>
                  <option value="CDF">CDF</option>
                </select>
                <input
                  type="text"
                  value={editorTarget.data.transactionRef}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, transactionRef: e.target.value } })}
                  placeholder="Référence Mobile Money"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={editorTarget.data.status}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, status: e.target.value as PaymentCapture['status'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="VALIDE">VALIDÉ</option>
                  <option value="EN_ATTENTE">EN ATTENTE</option>
                  <option value="REJETE">REJETÉ / ANNULÉ</option>
                </select>
                <input
                  type="text"
                  value={editorTarget.data.beneficiaryName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, beneficiaryName: e.target.value } })}
                  placeholder="Bénéficiaire"
                  className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
                />
              </div>
            )}

            {editorTarget.kind === 'debt' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.vendorName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, vendorName: e.target.value } })}
                  placeholder="Nom Vendeur *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.vendorPhone}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, vendorPhone: e.target.value } })}
                  placeholder="Téléphone Vendeur *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editorTarget.data.orderNumber}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, orderNumber: e.target.value } })}
                  placeholder="N° Facture"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="number"
                  value={editorTarget.data.debtUsd}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, debtUsd: Number(e.target.value) } })}
                  placeholder="Montant Dette 20% ($)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
                <select
                  value={editorTarget.data.status}
                  onChange={(e) =>
                    setEditorTarget({
                      ...editorTarget,
                      data: {
                        ...editorTarget.data,
                        status: e.target.value as VendorDebt['status'],
                        blocked: e.target.value === 'BLOQUE_24H',
                      },
                    })
                  }
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="IMPAYEE">IMPAYÉE</option>
                  <option value="PAYEE">PAYÉE (Débloquée)</option>
                  <option value="BLOQUE_24H">BLOQUÉ 24H</option>
                </select>
                <input
                  type="number"
                  value={editorTarget.data.saleAmountUsd}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, saleAmountUsd: Number(e.target.value) } })}
                  placeholder="Vente totale ($)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            )}

            {editorTarget.kind === 'claim' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.clientName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, clientName: e.target.value } })}
                  placeholder="Nom Client Plaignant *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  value={editorTarget.data.clientPhone}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, clientPhone: e.target.value } })}
                  placeholder="Téléphone Client"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.vendorName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, vendorName: e.target.value } })}
                  placeholder="Nom Vendeur / Expert visé *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  value={editorTarget.data.vendorPhone}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, vendorPhone: e.target.value } })}
                  placeholder="Téléphone Vendeur / Expert"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={editorTarget.data.severity}
                  onChange={(e) => {
                    const sev = e.target.value as 'PETITE' | 'GROSSE';
                    setEditorTarget({
                      ...editorTarget,
                      data: { ...editorTarget.data, severity: sev, deadlineHours: sev === 'PETITE' ? 72 : 168 },
                    });
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="PETITE">PETITE (Délai 72h)</option>
                  <option value="GROSSE">GROSSE (Délai 7 jours)</option>
                </select>
                <select
                  value={editorTarget.data.status}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, status: e.target.value as NayoClaim['status'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="OUVERTE">OUVERTE</option>
                  <option value="CONVOQUE_AU_CENTRE">CONVOQUÉ AU CENTRE</option>
                  <option value="RESOLUE">RÉSOLUE</option>
                  <option value="BLOQUEE_AUTO">BLOQUÉE AUTO</option>
                  <option value="BAN_DEFINITIF">BAN DÉFINITIF</option>
                </select>
                <textarea
                  rows={2}
                  value={editorTarget.data.reason}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, reason: e.target.value } })}
                  placeholder="Motif détaillé de la réclamation..."
                  className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
                />
              </div>
            )}

            {editorTarget.kind === 'co-vendor' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.name}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, name: e.target.value } })}
                  placeholder="Nom Boutique Ciel Ouvert *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.whatsapp}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, whatsapp: e.target.value } })}
                  placeholder="WhatsApp *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={editorTarget.data.tableType}
                  onChange={(e) => {
                    const t = e.target.value as CielOuvertVendorRecord['tableType'];
                    const price =
                      t.includes('2')
                        ? cielOuvertState.tablePrices.table2h
                        : t.includes('6') || t.includes('Demi')
                          ? cielOuvertState.tablePrices.table6h
                          : t.includes('10')
                            ? cielOuvertState.tablePrices.table10h
                            : cielOuvertState.tablePrices.table24h;
                    setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, tableType: t, tablePriceUsd: price } });
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="Formule 2H">Formule 2H</option>
                  <option value="Formule 6H">Formule 6H</option>
                  <option value="Formule 10H">Formule 10H</option>
                  <option value="Formule 24H">Formule 24H</option>
                </select>
                <input
                  type="number"
                  value={editorTarget.data.tablePriceUsd}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, tablePriceUsd: Number(e.target.value) } })}
                  placeholder="Prix Table ($)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
                <input
                  type="text"
                  value={editorTarget.data.commune}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, commune: e.target.value } })}
                  placeholder="Commune"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editorTarget.data.status}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, status: e.target.value as CielOuvertVendorRecord['status'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="ACTIF">ACTIF</option>
                  <option value="EN ATTENTE">EN ATTENTE</option>
                  <option value="ANNULE">ANNULÉ</option>
                </select>
              </div>
            )}

            {editorTarget.kind === 'account' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.name}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, name: e.target.value } })}
                  placeholder="Nom / Entreprise *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.phone}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, phone: e.target.value } })}
                  placeholder="Téléphone *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editorTarget.data.category}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, category: e.target.value } })}
                  placeholder="Catégorie / Métier"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editorTarget.data.matricule}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, matricule: e.target.value } })}
                  placeholder="Matricule"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={editorTarget.data.province || 'Kinshasa'}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    const firstCity = (DRC_PROVINCE_CITIES[nextProv] || ['Centre-Ville'])[0];
                    setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, province: nextProv, commune: firstCity } });
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editorTarget.data.commune}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, commune: e.target.value } })}
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="email"
                  value={editorTarget.data.email || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, email: e.target.value } })}
                  placeholder="Email (optionnel)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editorTarget.data.status}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, status: e.target.value as AdminRegisteredAccount['status'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="ACTIF">ACTIF</option>
                  <option value="EN ATTENTE">EN ATTENTE</option>
                  <option value="BLOQUÉ">BLOQUÉ</option>
                  <option value="ANNULÉ">ANNULÉ</option>
                </select>
                <label className="flex items-center gap-2 font-bold text-slate-700 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={editorTarget.data.walletActivated}
                    onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, walletActivated: e.target.checked } })}
                  />
                  <span>Wallet Officiel NAYO PRO activé sur ce numéro</span>
                </label>
              </div>
            )}

            {editorTarget.kind === 'expert' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.name}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, name: e.target.value } })}
                  placeholder="Nom Expert *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.profession}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, profession: e.target.value } })}
                  placeholder="Métier / Catégorie *"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editorTarget.data.whatsapp || editorTarget.data.phone || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, whatsapp: e.target.value, phone: e.target.value } })}
                  placeholder="Téléphone / WhatsApp"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editorTarget.data.priceLabel || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, priceLabel: e.target.value } })}
                  placeholder="Tarif / Prix affiché"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editorTarget.data.province || 'Kinshasa'}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    const firstCity = (DRC_PROVINCE_CITIES[nextProv] || ['Centre-Ville'])[0];
                    setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, province: nextProv, commune: firstCity } });
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editorTarget.data.commune}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, commune: e.target.value } })}
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editorTarget.data.subscriptionStatus}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, subscriptionStatus: e.target.value as ExpertProfile['subscriptionStatus'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold sm:col-span-2"
                >
                  <option value="ACTIF">ACTIF</option>
                  <option value="EN ATTENTE">EN ATTENTE</option>
                  <option value="SUSPENDU">SUSPENDU</option>
                  <option value="INACTIF">INACTIF</option>
                </select>
                <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#00C2A8] px-3 py-2 text-[11px] font-black text-[#071A3E] cursor-pointer hover:bg-emerald-50">
                    <Upload className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Photo (max 50 Mo)</span>
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      disabled={editorUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleEditorMediaUpload(f, 'PHOTO');
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-amber-400 px-3 py-2 text-[11px] font-black text-[#071A3E] cursor-pointer hover:bg-amber-50">
                    <Video className="w-3.5 h-3.5 text-amber-600" />
                    <span>Vidéo (max 500 Mo / 5 min)</span>
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                      disabled={editorUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleEditorMediaUpload(f, 'VIDEO');
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={editorTarget.data.description || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, description: e.target.value } })}
                  placeholder="Description..."
                  className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
                />
              </div>
            )}

            {editorTarget.kind === 'product' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.name}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, name: e.target.value } })}
                  placeholder="Nom du Produit *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  value={editorTarget.data.category || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, category: e.target.value } })}
                  placeholder="Catégorie (ex: Matériaux, Boutique...)"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editorTarget.data.supplier}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, supplier: e.target.value } })}
                  placeholder="Vendeur / Dépôt"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  value={editorTarget.data.priceCdf}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, priceCdf: Number(e.target.value) } })}
                  placeholder="Prix (CDF)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
                <input
                  type="text"
                  value={editorTarget.data.whatsapp || editorTarget.data.sellerPhone || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, whatsapp: e.target.value, sellerPhone: e.target.value } })}
                  placeholder="WhatsApp Vendeur"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={editorTarget.data.province || 'Kinshasa'}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    const firstCity = (DRC_PROVINCE_CITIES[nextProv] || ['Centre-Ville'])[0];
                    setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, province: nextProv, commune: firstCity } });
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editorTarget.data.commune}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, commune: e.target.value } })}
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <label className="flex items-center gap-2 font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={editorTarget.data.inStock}
                    onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, inStock: e.target.checked } })}
                  />
                  <span>Produit disponible en stock</span>
                </label>
                <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#00C2A8] px-3 py-2 text-[11px] font-black text-[#071A3E] cursor-pointer hover:bg-emerald-50">
                    <Upload className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Photo Produit (max 50 Mo)</span>
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      disabled={editorUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleEditorMediaUpload(f, 'PHOTO');
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-amber-400 px-3 py-2 text-[11px] font-black text-[#071A3E] cursor-pointer hover:bg-amber-50">
                    <Video className="w-3.5 h-3.5 text-amber-600" />
                    <span>Vidéo Produit (max 500 Mo)</span>
                    <input
                      type="file"
                      accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                      disabled={editorUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleEditorMediaUpload(f, 'VIDEO');
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                {(editorTarget.data.videoUrl || editorTarget.data.photoDataUrl || editorTarget.data.photoUrl) && (
                  <div className="sm:col-span-2 flex flex-wrap gap-3 items-center text-[11px] font-bold text-emerald-700">
                    {(editorTarget.data.photoDataUrl || editorTarget.data.photoUrl) && (
                      <span>Photo prête ✓</span>
                    )}
                    {editorTarget.data.videoUrl && (
                      <span>Vidéo prête ✓</span>
                    )}
                  </div>
                )}
                <textarea
                  rows={2}
                  value={editorTarget.data.description}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, description: e.target.value } })}
                  placeholder="Description du produit..."
                  className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
                />
              </div>
            )}

            {editorTarget.kind === 'order' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.orderNumber}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, orderNumber: e.target.value } })}
                  placeholder="N° Commande *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.clientName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, clientName: e.target.value } })}
                  placeholder="Nom Client *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  value={editorTarget.data.clientPhone}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, clientPhone: e.target.value } })}
                  placeholder="Téléphone Client"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editorTarget.data.vendorName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, vendorName: e.target.value } })}
                  placeholder="Vendeur / Entreprise"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.itemName}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, itemName: e.target.value } })}
                  placeholder="Article commandé *"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  value={editorTarget.data.amountUsd}
                  onChange={(e) =>
                    setEditorTarget({
                      ...editorTarget,
                      data: {
                        ...editorTarget.data,
                        amountUsd: Number(e.target.value),
                        amountCdf: Math.round(Number(e.target.value) * (controls.tauxUSD || 2300)),
                      },
                    })
                  }
                  placeholder="Montant ($)"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
                <select
                  value={editorTarget.data.status}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, status: e.target.value as AdminOrderRecord['status'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold sm:col-span-2"
                >
                  <option value="EN ATTENTE">EN ATTENTE</option>
                  <option value="CONFIRMÉE">CONFIRMÉE</option>
                  <option value="EN LIVRAISON">EN LIVRAISON</option>
                  <option value="LIVRÉE">LIVRÉE</option>
                  <option value="ANNULÉE">ANNULÉE</option>
                </select>
              </div>
            )}

            {editorTarget.kind === 'ad' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.title}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, title: e.target.value } })}
                  placeholder="Titre Publicité / Vidéo *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  value={editorTarget.data.nomSociete || editorTarget.data.providerName || ''}
                  onChange={(e) =>
                    setEditorTarget({
                      ...editorTarget,
                      data: { ...editorTarget.data, nomSociete: e.target.value, providerName: e.target.value },
                    })
                  }
                  placeholder="Entreprise / Compte"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editorTarget.data.numeroWhatsapp || editorTarget.data.whatsappLink || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, numeroWhatsapp: e.target.value, whatsappLink: e.target.value } })}
                  placeholder="WhatsApp"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editorTarget.data.priceLabel || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, priceLabel: e.target.value } })}
                  placeholder="Prix / Offre"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editorTarget.data.providerProvince || 'Kinshasa'}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    const firstCity = (DRC_PROVINCE_CITIES[nextProv] || ['Centre-Ville'])[0];
                    setEditorTarget({
                      ...editorTarget,
                      data: {
                        ...editorTarget.data,
                        providerProvince: nextProv,
                        targetProvince: nextProv,
                        providerCommune: firstCity,
                        targetCommune: firstCity,
                      },
                    });
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((prov) => (
                    <option key={prov} value={prov}>
                      {prov}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={editorTarget.data.providerCommune || ''}
                  onChange={(e) =>
                    setEditorTarget({
                      ...editorTarget,
                      data: { ...editorTarget.data, providerCommune: e.target.value, targetCommune: e.target.value },
                    })
                  }
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={editorTarget.data.status || 'ACTIVE'}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, status: e.target.value as BillboardAd['status'] } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="EN PAUSE">EN PAUSE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
                <select
                  value={editorTarget.data.mediaType || 'PHOTO'}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, mediaType: e.target.value as 'PHOTO' | 'VIDEO' } })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="PHOTO">Format : PHOTO (max 50 Mo)</option>
                  <option value="VIDEO">Format : VIDÉO (max 500 Mo / 5 min)</option>
                </select>
                <div className="sm:col-span-2 grid grid-cols-2 gap-2">
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#00C2A8] px-3 py-2 text-[11px] font-black text-[#071A3E] cursor-pointer hover:bg-emerald-50">
                    <Upload className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Charger Photo (50 Mo max)</span>
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      disabled={editorUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleEditorMediaUpload(f, 'PHOTO');
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                  <label className="flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-amber-400 px-3 py-2 text-[11px] font-black text-[#071A3E] cursor-pointer hover:bg-amber-50">
                    <Video className="w-3.5 h-3.5 text-amber-600" />
                    <span>Charger Vidéo (500 Mo / 5 min)</span>
                    <input
                      type="file"
                      accept={BILLBOARD_FILE_INPUT_ACCEPT}
                      disabled={editorUploading}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleEditorMediaUpload(f, f.type.startsWith('image/') ? 'PHOTO' : 'VIDEO');
                        e.currentTarget.value = '';
                      }}
                      className="hidden"
                    />
                  </label>
                </div>
                {editorTarget.data.videoUrl && (
                  <video
                    src={editorTarget.data.videoUrl}
                    controls
                    className="sm:col-span-2 w-full max-h-40 rounded-xl bg-black"
                  />
                )}
                <textarea
                  rows={2}
                  value={editorTarget.data.description || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, description: e.target.value } })}
                  placeholder="Texte / Description..."
                  className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
                />
              </div>
            )}

            {editorTarget.kind === 'cv' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={editorTarget.data.nom}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, nom: e.target.value } })}
                  placeholder="Nom Candidat *"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  required
                  value={editorTarget.data.metier}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, metier: e.target.value } })}
                  placeholder="Métier / Poste visé *"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editorTarget.data.whatsapp}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, whatsapp: e.target.value } })}
                  placeholder="WhatsApp"
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={editorTarget.data.ville}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, ville: e.target.value } })}
                  placeholder="Ville / Commune"
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={editorTarget.data.experience}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, experience: e.target.value } })}
                  placeholder="Expérience"
                  className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
                />
                <label className="sm:col-span-2 flex items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#00C2A8] px-3 py-2 text-[11px] font-black text-[#071A3E] cursor-pointer hover:bg-emerald-50">
                  <Upload className="w-3.5 h-3.5 text-[#00C2A8]" />
                  <span>Photo Candidat (max 50 Mo)</span>
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={editorUploading}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleEditorMediaUpload(f, 'PHOTO');
                      e.currentTarget.value = '';
                    }}
                    className="hidden"
                  />
                </label>
                <textarea
                  rows={2}
                  value={editorTarget.data.description || ''}
                  onChange={(e) => setEditorTarget({ ...editorTarget, data: { ...editorTarget.data, description: e.target.value } })}
                  placeholder="Description du profil..."
                  className="rounded-xl border border-slate-300 px-3 py-2 sm:col-span-2"
                />
              </div>
            )}

            {(editorUploading || editorUploadProgress > 0) && (
              <div className="p-3 rounded-xl bg-slate-50 border border-[#00C2A8]/40 space-y-1.5">
                <div className="flex items-center justify-between text-[11px] font-black text-[#071A3E]">
                  <span className="truncate">{editorUploadLabel || 'Envoi en cours...'}</span>
                  <span className="font-mono-num">{editorUploadProgress}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full bg-[#00C2A8] transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(0, editorUploadProgress))}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setEditorTarget(null);
                  setEditorUploadProgress(0);
                  setEditorUploadLabel('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={savingEditor || editorUploading}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black shadow disabled:opacity-60"
              >
                {savingEditor ? 'Enregistrement...' : editorUploading ? `Envoi ${editorUploadProgress}%...` : 'Enregistrer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL INSCRIRE (ENTREPRISE / CLIENT / VENDEUR / FOURNISSEUR / EXPERT) */}
      {inscrireOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleSubmitInscrire}
            className="bg-white rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border-2 border-[#071A3E] text-xs my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] text-[10px] font-black uppercase">
                  <UserPlus className="w-3 h-3" />
                  INSCRIPTION DIRECTE PAR ADMIN
                </span>
                <h3 className="font-display font-black text-lg text-[#071A3E] mt-1">
                  Inscrire un Nouveau Compte
                </h3>
              </div>
              <button type="button" onClick={() => setInscrireOpen(false)} className="p-1.5 rounded-full bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* 5 RÔLES EXACTS */}
            <div>
              <label className="block font-black text-slate-700 mb-1.5">Choisir le type de compte à inscrire *</label>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {(
                  [
                    { id: 'ENTREPRISE', label: 'Entreprise', icon: <Building2 className="w-3.5 h-3.5" /> },
                    { id: 'CLIENT', label: 'Client', icon: <User className="w-3.5 h-3.5" /> },
                    { id: 'VENDEUR', label: 'Vendeur', icon: <Store className="w-3.5 h-3.5" /> },
                    { id: 'FOURNISSEUR', label: 'Fournisseur', icon: <Truck className="w-3.5 h-3.5" /> },
                    { id: 'EXPERT', label: 'Expert', icon: <Wrench className="w-3.5 h-3.5" /> },
                  ] as const
                ).map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => setInscrireRole(r.id)}
                    className={`py-2 px-2 rounded-xl font-black text-[11px] flex items-center justify-center gap-1 border transition-all ${
                      inscrireRole === r.id
                        ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E] shadow'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {r.icon}
                    <span>{r.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nom / Entreprise *</label>
                <input
                  type="text"
                  required
                  value={inscrireName}
                  onChange={(e) => setInscrireName(e.target.value)}
                  placeholder="Ex. Entreprise Congo BTP"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Téléphone WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={inscrirePhone}
                  onChange={(e) => setInscrirePhone(e.target.value)}
                  placeholder="+243 ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Catégorie / Métier *</label>
                <input
                  type="text"
                  required
                  value={inscrireCategory}
                  onChange={(e) => setInscrireCategory(e.target.value)}
                  placeholder="Ex. Quincaillerie, Plombier, BTP..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Email (facultatif)</label>
                <input
                  type="email"
                  value={inscrireEmail}
                  onChange={(e) => setInscrireEmail(e.target.value)}
                  placeholder="email@exemple.com"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Province</label>
                <select
                  value={inscrireProvince}
                  onChange={(e) => {
                    setInscrireProvince(e.target.value);
                    setInscrireCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Commune / Ville</label>
                <input
                  type="text"
                  value={inscrireCommune}
                  onChange={(e) => setInscrireCommune(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Adresse exacte</label>
                <input
                  type="text"
                  value={inscrireAddress}
                  onChange={(e) => setInscrireAddress(e.target.value)}
                  placeholder="Avenue, Numéro, Quartier"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Code Secret (4 chiffres)</label>
                <input
                  type="text"
                  maxLength={4}
                  value={inscrireSecretCode}
                  onChange={(e) => setInscrireSecretCode(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
              </div>
            </div>

            {inscrireRole !== 'CLIENT' && (
              <label className="flex items-center gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 font-bold text-emerald-950">
                <input
                  type="checkbox"
                  checked={inscrireWalletActive}
                  onChange={(e) => setInscrireWalletActive(e.target.checked)}
                />
                <span>Activer immédiatement le Wallet NAYO PRO sur ce numéro</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setInscrireOpen(false)}
                className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={inscrireBusy}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black shadow-md disabled:opacity-60"
              >
                {inscrireBusy ? 'Enregistrement...' : `INSCRIRE (${inscrireRole}) MAINTENANT`}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL ZOOM PHOTO / CAPTURE DE PAIEMENT */}
      {previewImageUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-4 space-y-3 shadow-2xl border border-white/20 my-auto">
            <div className="flex items-center justify-between">
              <span className="font-display font-extrabold text-sm text-[#071A3E] flex items-center gap-2">
                <ZoomIn className="w-4 h-4 text-[#00C2A8]" />
                Aperçu Haute Résolution
              </span>
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200"
              >
                <X className="w-5 h-5 text-slate-700" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden bg-slate-100 max-h-[75vh] flex items-center justify-center">
              <img src={previewImageUrl} alt="Document plein écran" className="w-full h-auto max-h-[75vh] object-contain" />
            </div>
          </div>
        </div>
      )}

      {/* MODAL MOTIF DE REJET */}
      {rejectModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-auto">
            <h3 className="font-display font-extrabold text-base text-red-600 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Motif du Refus
            </h3>
            <textarea
              rows={3}
              value={rejectionReasonInput}
              onChange={(e) => setRejectionReasonInput(e.target.value)}
              className="w-full p-3 rounded-xl border border-slate-300 text-xs"
              placeholder="Saisissez le motif..."
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmRejection}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-black shadow"
              >
                Confirmer le Refus
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL RÉSOLUTION CONVOCATION AU CENTRE */}
      {resolveClaimTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200 my-auto">
            <h3 className="font-display font-extrabold text-base text-[#071A3E] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Validation de Comparution au Centre NAYO PRO
            </h3>
            <p className="text-xs text-slate-600">
              Saisissez son Code Matricule officiel pour certifier le passage et débloquer son compte :
            </p>
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">Code Matricule vérifié</label>
              <input
                type="text"
                value={resolveMatriculeInput}
                onChange={(e) => {
                  setResolveMatriculeInput(e.target.value);
                  if (resolveMatriculeError) setResolveMatriculeError(null);
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-black text-sm"
                placeholder="Ex. NAYO-VD-2025-014"
              />
              {resolveMatriculeError && <p className="mt-1.5 text-xs font-bold text-red-600">{resolveMatriculeError}</p>}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setResolveClaimTarget(null);
                  setResolveMatriculeError(null);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleConfirmResolveAtCentre}
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black shadow"
              >
                Certifier &amp; Débloquer
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
