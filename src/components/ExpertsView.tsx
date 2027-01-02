import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Building2,
  Calendar,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Filter,
  Handshake,
  Heart,
  Home,
  Image as ImageIcon,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Mic,
  Navigation,
  Package,
  Phone,
  Plus,
  PlusCircle,
  Search,
  Send,
  ShieldAlert,
  ShoppingBag,
  Star,
  Tag,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import {
  BRAND_INFO,
  DRC_PROVINCE_CITIES,
  DRC_PROVINCES,
  INDUSTRIAL_CATALOG_AJ,
  TRANSVERSAL_ACTIONS,
  isExpertVerifiedStrict,
} from '../data/kinshasaData.ts';
import { api, getContactGoUrl } from '../lib/api.ts';
import { FOLLOW_UPDATED_EVENT, getFollowedIds, toggleFollowId } from '../lib/captureValidation.ts';
import { buildCardWhatsappUrl, formatPubDate, formatWhatsappDisplay, hasCardPhone } from '../lib/cardFormat.ts';
import { MultiPrice, useCurrency } from '../lib/currency.tsx';
import { publishExpertDirectOnline } from '../lib/firestoreSync.ts';
import {
  estimateDrivingMinutes,
  formatDistanceLabel,
  formatDurationLabel,
  getCommuneCoords,
  getNeighboringCommunes,
  getProviderCoords,
  haversineDistanceKm,
  type GeoPoint,
} from '../lib/geo.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import {
  getLocalizedDeptName,
  getLocalizedService,
  getLocalizedTransversalAction,
} from '../lib/translations/departments.ts';
import {
  DEPARTMENT_PHOTO_MAP,
  V5_HERO_PHOTOS,
  analyzeProblemPhoto,
  compressImageFile,
  parseVoiceQuery,
  speakNayo,
} from '../lib/v5Assets.ts';
import type {
  CurrencyCode,
  DepartmentItem,
  ExpertProfile,
  MaterialItem,
  PartnerItem,
  UserAccount,
} from '../types.ts';
import { DepartmentIcon, ExpertAvatar } from './BrandVisuals.tsx';
import { DepartmentsServicesBrowser } from './DepartmentsServicesBrowser.tsx';
import { DrcLocationFields } from './DrcLocationFields.tsx';
import { ExpertsInteractiveMap } from './ExpertsInteractiveMap.tsx';
import { SubscriptionStatusWidget } from './SubscriptionStatusWidget.tsx';
import type { SubscriptionPlanId } from '../lib/subscriptionSystem.ts';

export interface ExpertMarketProduct {
  id: string;
  name: string;
  priceUsd: number;
  description: string;
  photoUrl: string;
  isMyProduct?: boolean;
}

interface RentalCatalogItem {
  id: string;
  name: string;
  category: string;
  pricePerDayUsd: number;
  photoUrl: string;
  location: string;
}

const RENTAL_CATALOG_ITEMS: RentalCatalogItem[] = [
  {
    id: 'rent-maison-1',
    name: 'Maison / Villa meublée',
    category: 'Maison',
    pricePerDayUsd: 75,
    photoUrl: 'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=700&q=80',
    location: 'Gombe · Kinshasa',
  },
  {
    id: 'rent-voiture-1',
    name: 'Voiture 4x4 Toyota Prado',
    category: 'Voiture',
    pricePerDayUsd: 60,
    photoUrl: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=700&q=80',
    location: 'Kinshasa & Provinces',
  },
  {
    id: 'rent-appart-1',
    name: 'Appartement moderne 2 chambres',
    category: 'Appartement',
    pricePerDayUsd: 45,
    photoUrl: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=700&q=80',
    location: 'Ngaliema · Kinshasa',
  },
  {
    id: 'rent-groupe-1',
    name: 'Groupe Électrogène 50 kVA',
    category: 'Équipement',
    pricePerDayUsd: 50,
    photoUrl: 'https://images.unsplash.com/photo-1581092580497-e0d23cbdf1dc?auto=format&fit=crop&w=700&q=80',
    location: 'Limete · Kinshasa',
  },
];

const RESERVATION_OPTIONS = [
  { id: 'res-visite', label: 'Visite technique & Devis sur site', priceUsd: 15 },
  { id: 'res-plombier', label: 'Intervention Plombier / Électricien', priceUsd: 25 },
  { id: 'res-salle', label: 'Salle de réunion / Bureau équipé', priceUsd: 40 },
  { id: 'res-demenagement', label: 'Équipe & Véhicule de transport', priceUsd: 55 },
] as const;

interface QuickQuoteRequest {
  id: string;
  what: string;
  description: string;
  budgetUsd: number;
  budgetDisplay: string;
  date: string;
  city: string;
  targetExpertName?: string;
  status: string;
  createdAt: string;
}

interface QuickSupplierCard {
  id: string;
  name: string;
  sells: string;
  city: string;
  phone: string;
  products: Array<{ id: string; name: string; unit: string; priceUsd: number; photoUrl: string }>;
}

interface QuickPartnerCard {
  id: string;
  name: string;
  domain: string;
  lookingFor: string;
  whatsappUrl?: string;
}

const DEFAULT_QUICK_PARTNERS: QuickPartnerCard[] = [
  {
    id: 'qp-vodacom',
    name: 'Vodacom M-Pesa RDC',
    domain: 'Paiements Mobiles & Télécoms',
    lookingFor: 'Partenaires marchands, points relais et prestataires acceptant M-Pesa en RDC',
    whatsappUrl: 'https://wa.me/243818477556',
  },
  {
    id: 'qp-orange',
    name: 'Orange Money RDC',
    domain: 'Fintech & Services Numériques',
    lookingFor: 'Artisans, fournisseurs et entreprises BTP pour encaissements mobiles rapides',
    whatsappUrl: 'https://wa.me/243818477556',
  },
  {
    id: 'qp-btp',
    name: 'BTP Congo Invest',
    domain: 'Construction & Génie Civil',
    lookingFor: 'Sous-traitants qualifiés (plombiers, maçons, électriciens) sur Kinshasa & Lubumbashi',
  },
  {
    id: 'qp-solar',
    name: 'SolarTech RDC',
    domain: 'Énergie Solaire & Équipements',
    lookingFor: 'Installateurs certifiés et revendeurs provinciaux pour kits solaires',
  },
];

const DEFAULT_SUPPLIERS_FALLBACK: QuickSupplierCard[] = [
  {
    id: 'sup-limete',
    name: 'Dépôt Central Limete Matériaux',
    sells: 'Ciment gris, Fer à béton, Tôles, Peinture',
    city: 'Kinshasa · Limete',
    phone: '',
    products: [
      {
        id: 'sup-p-1',
        name: 'Ciment Gris 42.5 (Sac 50 kg)',
        unit: 'Sac 50 kg',
        priceUsd: 14,
        photoUrl: 'https://images.unsplash.com/photo-1518709766631-a6a7f45921c3?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'sup-p-2',
        name: 'Fer à béton torsadé 12mm',
        unit: 'Barre 12m',
        priceUsd: 11,
        photoUrl: 'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=600&q=80',
      },
    ],
  },
  {
    id: 'sup-fleuve',
    name: 'Carrière & Scierie Fleuve Kinshasa',
    sells: 'Sable fin, Caillasse concassée, Bois rouge & madriers',
    city: 'Kinshasa · Kintambo',
    phone: '',
    products: [
      {
        id: 'sup-p-3',
        name: 'Sable Fin de Rivière (Benne 10T)',
        unit: 'Camion 10T',
        priceUsd: 180,
        photoUrl: 'https://images.unsplash.com/photo-1590496793929-36417d3117de?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'sup-p-4',
        name: 'Bois Rouge & Madriers Traités (4m)',
        unit: 'Lot de 10 pièces',
        priceUsd: 85,
        photoUrl: 'https://images.unsplash.com/photo-1513467535987-fd81bc7d62f8?auto=format&fit=crop&w=600&q=80',
      },
    ],
  },
  {
    id: 'sup-electro',
    name: 'Kinshasa Électro & Solaire Pro',
    sells: 'Panneaux solaires, Batteries, Onduleurs, Câblage',
    city: 'Kinshasa · Gombe',
    phone: '',
    products: [
      {
        id: 'sup-p-5',
        name: 'Kit Solaire 300W + Onduleur',
        unit: 'Kit complet',
        priceUsd: 145,
        photoUrl: 'https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'sup-p-6',
        name: 'Câble Cuivre 3x2.5mm (Rouleau 100m)',
        unit: 'Rouleau 100m',
        priceUsd: 65,
        photoUrl: 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=600&q=80',
      },
    ],
  },
];

interface ExpertsViewProps {
  departments: DepartmentItem[];
  experts: ExpertProfile[];
  currentUser?: UserAccount | null;
  initialQuery?: string;
  initialDepartmentId?: string;
  initialProvince?: string;
  initialCommune?: string;
  userGps: GeoPoint | null;
  referenceProvince: string;
  referenceCommune: string;
  gpsStatus: 'idle' | 'loading' | 'ok' | 'error';
  onRequestGps: () => void;
  onChangeReferenceProvince: (province: string) => void;
  onChangeReferenceCommune: (commune: string) => void;
  externalFocusExpertId?: string | null;
  externalRouteExpertId?: string | null;
  externalActionNonce?: number;
  onSelectExpert: (expert: ExpertProfile) => void;
  onBecomeExpert: () => void;
  expertProducts?: ExpertMarketProduct[];
  onAddExpertProduct?: (product: ExpertMarketProduct) => void;
  materials?: MaterialItem[];
  partners?: PartnerItem[];
  hasMoreExperts?: boolean;
  onLoadMoreExperts?: () => void;
  onOpenSubscription?: (planId?: SubscriptionPlanId) => void;
}

export const ExpertsView: React.FC<ExpertsViewProps> = ({
  departments,
  experts,
  currentUser,
  initialQuery = '',
  initialDepartmentId = 'all',
  initialProvince = 'all',
  initialCommune = 'all',
  userGps,
  referenceProvince,
  referenceCommune,
  gpsStatus,
  onRequestGps,
  onChangeReferenceProvince,
  onChangeReferenceCommune,
  externalFocusExpertId,
  externalRouteExpertId,
  externalActionNonce,
  onSelectExpert,
  onBecomeExpert,
  expertProducts = [],
  onAddExpertProduct,
  materials = [],
  partners = [],
  hasMoreExperts = false,
  onLoadMoreExperts,
  onOpenSubscription,
}) => {
  const { lang, t, lightMode } = useLanguage();
  const { formatPrimary, rates, currency: contextCurrency } = useCurrency();

  const safeDepartments = useMemo(
    () => (Array.isArray(departments) ? departments.filter((d): d is DepartmentItem => Boolean(d && d.id)) : []),
    [departments]
  );
  const safeExperts = useMemo(
    () => (Array.isArray(experts) ? experts.filter((e): e is ExpertProfile => Boolean(e && e.id)) : []),
    [experts]
  );
  const safeMaterials = useMemo(
    () => (Array.isArray(materials) ? materials.filter((m): m is MaterialItem => Boolean(m && m.id)) : []),
    [materials]
  );
  const safePartners = useMemo(
    () => (Array.isArray(partners) ? partners.filter((p): p is PartnerItem => Boolean(p && p.id)) : []),
    [partners]
  );
  const safeExpertProducts = useMemo(
    () => (Array.isArray(expertProducts) ? expertProducts.filter((p): p is ExpertMarketProduct => Boolean(p && p.id)) : []),
    [expertProducts]
  );

  const activeCurrency: CurrencyCode = contextCurrency || 'CDF';
  const tauxUSD = Number(rates?.usdToCdf) > 0 ? Number(rates.usdToCdf) : 2300;
  const tauxEUR = Number(rates?.eurToCdf) > 0 ? Number(rates.eurToCdf) : 2650;

  const formatUsdInCurrency = (usdAmount: number, targetCurrency: CurrencyCode): string => {
    if (targetCurrency === 'USD') {
      const formatted = (Math.round(usdAmount * 100) / 100).toLocaleString('fr-FR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
      return `${formatted} $`;
    }
    if (targetCurrency === 'CDF') {
      return `${Math.round(usdAmount * tauxUSD).toLocaleString('fr-FR')} CDF`;
    }
    const eurVal = Math.round(((usdAmount * tauxUSD) / tauxEUR) * 100) / 100;
    return `${eurVal.toLocaleString('fr-FR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })} €`;
  };

  const formatSelectedPrice = (usdAmount: number): string => formatUsdInCurrency(usdAmount, activeCurrency);
  const formatAllThreeFromUsd = (usdAmount: number): string =>
    `${formatUsdInCurrency(usdAmount, 'USD')} · ${formatUsdInCurrency(usdAmount, 'CDF')} · ${formatUsdInCurrency(usdAmount, 'EUR')}`;

  const [activeQuickAction, setActiveQuickAction] = useState<
    | 'Acheter'
    | 'Vendre'
    | 'Louer'
    | 'Réserver'
    | 'Trouver un expert'
    | 'Demander un devis'
    | 'Trouver un fournisseur'
    | 'Trouver un partenaire'
    | null
  >(null);
  const [quickStatusMsg, setQuickStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [confirmedPurchaseIds, setConfirmedPurchaseIds] = useState<Record<string, boolean>>({});
  const [confirmedRentalIds, setConfirmedRentalIds] = useState<Record<string, boolean>>({});
  const [rentalDaysById, setRentalDaysById] = useState<Record<string, number>>({});
  const [followedIds, setFollowedIds] = useState<string[]>(() => getFollowedIds());

  useEffect(() => {
    const syncFollow = () => setFollowedIds(getFollowedIds());
    window.addEventListener(FOLLOW_UPDATED_EVENT, syncFollow);
    return () => window.removeEventListener(FOLLOW_UPDATED_EVENT, syncFollow);
  }, []);

  // Formulaire VENDRE
  const [sellName, setSellName] = useState('');
  const [sellPriceInput, setSellPriceInput] = useState('');
  const [sellPriceCurrency, setSellPriceCurrency] = useState<CurrencyCode>(activeCurrency);
  const [sellDescription, setSellDescription] = useState('');
  const [sellPhotoUrl, setSellPhotoUrl] = useState('');
  const sellPhotoInputRef = useRef<HTMLInputElement | null>(null);

  // Formulaire RÉSERVER
  const [reserveItem, setReserveItem] = useState<string>(RESERVATION_OPTIONS[0].label);
  const [reserveDate, setReserveDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [reservePeople, setReservePeople] = useState<number>(1);
  const [reservationConfirmedMsg, setReservationConfirmedMsg] = useState<string | null>(null);

  // 1. TROUVER UN EXPERT
  const [quickExpertSearch, setQuickExpertSearch] = useState('');
  const [autreDeptId, setAutreDeptId] = useState<string | null>(null);
  const [autreServiceText, setAutreServiceText] = useState('');
  const [selectedQuickExpert, setSelectedQuickExpert] = useState<ExpertProfile | null>(null);
  const [quickExpertContactOpen, setQuickExpertContactOpen] = useState(false);
  const [quickExpertContactMsg, setQuickExpertContactMsg] = useState('');

  // 2. DEMANDER UN DEVIS
  const [quoteWhat, setQuoteWhat] = useState('');
  const [quoteDesc, setQuoteDesc] = useState('');
  const [quoteBudgetInput, setQuoteBudgetInput] = useState('');
  const [quoteBudgetCurrency, setQuoteBudgetCurrency] = useState<CurrencyCode>(activeCurrency);
  const [quoteDate, setQuoteDate] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [quoteCity, setQuoteCity] = useState<string>(referenceCommune ? `${referenceProvince} · ${referenceCommune}` : 'Kinshasa');
  const [quoteTargetExpertName, setQuoteTargetExpertName] = useState<string>('');
  const [quickQuoteRequests, setQuickQuoteRequests] = useState<QuickQuoteRequest[]>([]);

  // 3. TROUVER UN FOURNISSEUR
  const [selectedSupplierId, setSelectedSupplierId] = useState<string | null>(null);
  const [contactSupplierId, setContactSupplierId] = useState<string | null>(null);
  const [supplierContactMsg, setSupplierContactMsg] = useState('');

  // 4. TROUVER UN PARTENAIRE
  const [proposePartnerId, setProposePartnerId] = useState<string | null>(null);
  const [partnerProposalName, setPartnerProposalName] = useState(currentUser?.name || '');
  const [partnerProposalText, setPartnerProposalText] = useState('');
  const [partnerProposalSentIds, setPartnerProposalSentIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setSellPriceCurrency(activeCurrency);
    setQuoteBudgetCurrency(activeCurrency);
  }, [activeCurrency]);

  const quickFilteredExperts = useMemo(() => {
    const q = quickExpertSearch.trim().toLowerCase();
    if (!q) return safeExperts;
    return safeExperts.filter((exp) =>
      `${exp.name || ''} ${exp.profession || ''} ${exp.commune || ''} ${exp.province || ''} ${exp.description || ''}`
        .toLowerCase()
        .includes(q)
    );
  }, [safeExperts, quickExpertSearch]);

  const quickSuppliersList = useMemo<QuickSupplierCard[]>(() => {
    if (safeMaterials.length === 0) return DEFAULT_SUPPLIERS_FALLBACK;
    const grouped = new Map<string, QuickSupplierCard>();
    for (const mat of safeMaterials) {
      const supName = mat.supplier || 'Fournisseur NAYOPRO';
      const existing = grouped.get(supName);
      const prodPriceUsd = Number(((Number(mat.priceCdf) || 0) / tauxUSD).toFixed(2));
      const prodPhoto =
        mat.photoDataUrl ||
        'https://images.unsplash.com/photo-1504917595217-d4dc5ebe6122?auto=format&fit=crop&w=600&q=80';
      const matCategory = String(mat.category || 'Matériaux');
      if (existing) {
        existing.products.push({
          id: mat.id,
          name: mat.name || 'Article',
          unit: mat.unit || 'Unité',
          priceUsd: prodPriceUsd,
          photoUrl: prodPhoto,
        });
        if (!existing.sells.includes(matCategory)) {
          existing.sells = `${existing.sells}, ${matCategory}`;
        }
      } else {
        grouped.set(supName, {
          id: mat.sellerId || `sup-${grouped.size + 1}`,
          name: supName,
          sells: `${mat.name || 'Article'} (${matCategory})`,
          city: `${mat.province || 'Kinshasa'} · ${mat.commune || 'Gombe'}`,
          phone: mat.sellerPhone || '',
          products: [
            {
              id: mat.id,
              name: mat.name || 'Article',
              unit: mat.unit || 'Unité',
              priceUsd: prodPriceUsd,
              photoUrl: prodPhoto,
            },
          ],
        });
      }
    }
    const list = Array.from(grouped.values());
    return list.length > 0 ? list : DEFAULT_SUPPLIERS_FALLBACK;
  }, [safeMaterials, tauxUSD]);

  const quickPartnersList = useMemo<QuickPartnerCard[]>(() => {
    const merged: QuickPartnerCard[] = [...DEFAULT_QUICK_PARTNERS];
    for (const p of safePartners) {
      if (!p.active || !p.name) continue;
      const pNameLower = String(p.name).toLowerCase();
      const already = merged.some(
        (m) => m.name.toLowerCase().includes(pNameLower) || pNameLower.includes(m.name.toLowerCase())
      );
      if (!already) {
        merged.push({
          id: p.id,
          name: p.name,
          domain: 'Réseau & Services NAYOPRO',
          lookingFor: 'Partenaires techniques, fournisseurs et entreprises locales en RDC',
          whatsappUrl: p.whatsappUrl,
        });
      }
    }
    return merged;
  }, [safePartners]);

  const [keyword, setKeyword] = useState(initialQuery);
  const [showDropdown, setShowDropdown] = useState(false);
  const [departmentId, setDepartmentId] = useState(initialDepartmentId || 'all');
  const [expandedDeptId, setExpandedDeptId] = useState<string | null>(
    initialDepartmentId && initialDepartmentId !== 'all' ? initialDepartmentId : null
  );
  const [showIndustrialAJ, setShowIndustrialAJ] = useState(false);
  const [deptDisplayMode, setDeptDisplayMode] = useState<'grid' | 'accordion'>('grid');

  const [filterProvince, setFilterProvince] = useState(initialProvince || 'all');
  const [commune, setCommune] = useState(initialCommune || 'all');
  const [maxPrice, setMaxPrice] = useState('all');
  const [minRating, setMinRating] = useState('0');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [dispoOnly, setDispoOnly] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [sortByDistance, setSortByDistance] = useState(true);
  const [viewMode, setViewMode] = useState<'both' | 'map' | 'list'>('both');
  const [localFocusId, setLocalFocusId] = useState<string | null>(null);
  const [localRouteId, setLocalRouteId] = useState<string | null>(null);
  const [localActionNonce, setLocalActionNonce] = useState(0);
  const [assistMsg, setAssistMsg] = useState<string | null>(null);

  const mapWrapperRef = useRef<HTMLDivElement | null>(null);

  const [demandNeed, setDemandNeed] = useState('');
  const [demandPhone, setDemandPhone] = useState(currentUser?.phone || '');
  const [demandUrgent, setDemandUrgent] = useState(true);
  const [demandSentMsg, setDemandSentMsg] = useState<string | null>(null);
  const [demandSending, setDemandSending] = useState(false);

  // Modal direct "Devenir Expert" -> collection Firestore 'experts'
  const [showExpertModal, setShowExpertModal] = useState(false);
  const [expNom, setExpNom] = useState(currentUser?.name || '');
  const [expDomaine, setExpDomaine] = useState('');
  const [expPrix, setExpPrix] = useState('');
  const [expAvis, setExpAvis] = useState('');
  const [expWhatsapp, setExpWhatsapp] = useState(currentUser?.phone || '');
  const [expVille, setExpVille] = useState(referenceCommune || 'Kinshasa');
  const [expPhotoUrl, setExpPhotoUrl] = useState('');
  const [expSaving, setExpSaving] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);
  const [expSuccess, setExpSuccess] = useState<string | null>(null);
  const [failedExpertPhotos, setFailedExpertPhotos] = useState<Record<string, boolean>>({});

  const handleExpPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 720, 0.78);
      setExpPhotoUrl(compressed);
    } catch {
      setExpError('Impossible de traiter cette photo.');
    }
  };

  const handleCreateExpertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);
    const nomClean = expNom.trim();
    const domaineClean = expDomaine.trim();
    const waClean = expWhatsapp.trim();
    if (!nomClean || !domaineClean || !waClean) {
      setExpError('Veuillez renseigner votre nom, votre domaine et votre numéro WhatsApp.');
      return;
    }
    const parsedPrice = expPrix.trim() ? Number(expPrix.replace(/[^\d.]/g, '')) : null;
    setExpSaving(true);
    try {
      await publishExpertDirectOnline({
        nom: nomClean,
        domaine: domaineClean,
        photoUrl: expPhotoUrl || undefined,
        prix: parsedPrice && Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : null,
        avis: expAvis.trim() || undefined,
        whatsapp: waClean,
        ville: expVille.trim() || 'Kinshasa',
      });
      setExpSuccess('Votre profil Expert a été enregistré en attente de validation par l’Administration NAYOpro. Vos coordonnées privées ne sont pas exposées publiquement.');
      setExpDomaine('');
      setExpPrix('');
      setExpAvis('');
      setExpPhotoUrl('');
      setShowExpertModal(false);
    } catch (err) {
      setExpError(err instanceof Error ? err.message : 'Erreur lors de la publication.');
    } finally {
      setExpSaving(false);
    }
  };

  useEffect(() => {
    setKeyword(initialQuery);
    setDepartmentId(initialDepartmentId || 'all');
    if (initialDepartmentId && initialDepartmentId !== 'all') {
      setExpandedDeptId(initialDepartmentId);
    }
    if (initialProvince) setFilterProvince(initialProvince);
    if (initialCommune) setCommune(initialCommune);
  }, [initialQuery, initialDepartmentId, initialProvince, initialCommune]);

  useEffect(() => {
    if (!externalActionNonce) return;
    setViewMode((prev) => (prev === 'list' ? 'both' : prev));
    setLocalFocusId(externalFocusExpertId || null);
    setLocalRouteId(externalRouteExpertId || null);
    setLocalActionNonce((n) => n + 1);
    setTimeout(() => {
      mapWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  }, [externalActionNonce, externalFocusExpertId, externalRouteExpertId]);

  const handleCardViewOnMap = (expert: ExpertProfile) => {
    setViewMode((prev) => (prev === 'list' ? 'both' : prev));
    setLocalFocusId(expert.id);
    setLocalRouteId(null);
    setLocalActionNonce((n) => n + 1);
    setTimeout(() => {
      mapWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleCardShowRoute = (expert: ExpertProfile) => {
    setViewMode((prev) => (prev === 'list' ? 'both' : prev));
    setLocalFocusId(expert.id);
    setLocalRouteId(expert.id);
    setLocalActionNonce((n) => n + 1);
    setTimeout(() => {
      mapWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  // Autocomplétion instantanée dès 2 lettres
  const liveSuggestions = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    if (q.length < 2) return [];
    const list: Array<{ label: string; sub: string; deptId?: string; query: string; expert?: ExpertProfile }> = [];
    for (const d of safeDepartments) {
      const deptLabel = getLocalizedDeptName(d, lang);
      const deptServices = Array.isArray(d.services) ? d.services : [];
      if (String(d.name || '').toLowerCase().includes(q) || deptLabel.toLowerCase().includes(q)) {
        list.push({
          label: deptLabel,
          sub: `${t.deptsAndServicesTitle} (${deptServices.length} ${tx(lang, 'services', 'misala', 'services', 'huduma')})`,
          deptId: d.id,
          query: '',
        });
      }
      for (const srv of deptServices) {
        if (typeof srv !== 'string') continue;
        const srvLabel = getLocalizedService(srv, lang);
        if ((srv.toLowerCase().includes(q) || srvLabel.toLowerCase().includes(q)) && list.length < 12) {
          list.push({ label: srvLabel, sub: deptLabel, deptId: d.id, query: srv });
        }
      }
    }
    for (const sub of INDUSTRIAL_CATALOG_AJ) {
      for (const item of sub.services) {
        if (item.toLowerCase().includes(q) && list.length < 14) {
          list.push({
            label: getLocalizedService(item, lang),
            sub: `${tx(lang, 'Catalogue Industriel', 'Catalogue ya Usine', 'Industrial Catalog', 'Katalogi ya Viwanda')} · ${sub.title}`,
            deptId: 'dept-17',
            query: item,
          });
        }
      }
    }
    for (const exp of safeExperts) {
      if (`${exp.name || ''} ${exp.profession || ''}`.toLowerCase().includes(q) && list.length < 16) {
        list.push({
          label: exp.name || 'Expert NAYOPRO',
          sub: `${exp.profession || 'Prestataire'} · ${exp.commune || 'Gombe'}`,
          query: exp.profession || exp.name || '',
          expert: exp,
        });
      }
    }
    return list.slice(0, 9);
  }, [keyword, safeDepartments, safeExperts, lang, t.deptsAndServicesTitle]);

  const handleVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) {
      setAssistMsg(
        tx(
          lang,
          'Micro indisponible sur ce navigateur : tapez 2 lettres ou appelez le +243 821 338 794.',
          'Micro ezali te awa : koma makoma mibale to benga +243 821 338 794.',
          'Microphone unavailable in this browser: type 2 letters or call +243 821 338 794.',
          'Maikrofoni haipatikani hapa: andika herufi 2 au piga +243 821 338 794.'
        )
      );
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-KE' : 'fr-FR';
      rec.onresult = (ev: any) => {
        const transcript = String(ev?.results?.[0]?.[0]?.transcript || '').trim();
        if (!transcript) return;
        const parsed = parseVoiceQuery(transcript);
        setKeyword(parsed.keyword || transcript);
        if (parsed.commune) setCommune(parsed.commune);
        api.trackAssistMode({ event: 'voice_search' }).catch(() => {});
        setAssistMsg(
          tx(
            lang,
            `Voix comprise : "${transcript}"`,
            `Mongongo eyokami : "${transcript}"`,
            `Voice recognized: "${transcript}"`,
            `Sauti imeeleweka: "${transcript}"`
          )
        );
        speakNayo(
          `${tx(lang, 'Recherche', 'Boluki', 'Search', 'Utafutaji')} ${parsed.keyword || transcript}`,
          lang
        );
      };
      rec.start();
    } catch {
      setAssistMsg(
        tx(
          lang,
          'Impossible de démarrer le micro.',
          'Ekoki te kobanda micro.',
          'Unable to start microphone.',
          'Imeshindwa kuanzisha maikrofoni.'
        )
      );
    }
  };

  const handlePhotoProblem = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await analyzeProblemPhoto(file, lang);
      api.trackAssistMode({ event: 'photo_search' }).catch(() => {});
      setKeyword(res.searchQuery);
      setDepartmentId(res.departmentId);
      setExpandedDeptId(res.departmentId);
      setAssistMsg(
        `${res.confidenceLabel} -> ${tx(lang, 'Filtre', 'Filtre', 'Filter', 'Kichujio')} "${res.searchQuery}" ${tx(lang, 'appliqué.', 'etyami.', 'applied.', 'imetumika.')}`
      );
      speakNayo(res.confidenceLabel, lang);
    } finally {
      e.target.value = '';
    }
  };

  const referencePoint = useMemo(
    () => userGps || getCommuneCoords(referenceCommune, referenceProvince),
    [userGps, referenceCommune, referenceProvince]
  );

  const availableCitiesForRef = useMemo(
    () => DRC_PROVINCE_CITIES[referenceProvince] || DRC_PROVINCE_CITIES.Kinshasa,
    [referenceProvince]
  );

  // Recherche intelligente à 3 niveaux (Commune -> Communes voisines -> Province + Mobiles canTravel)
  const smartRanked = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const baseFiltered = safeExperts.filter((p) => {
      if (departmentId !== 'all' && p.departmentId !== departmentId) return false;
      if (verifiedOnly && !isExpertVerifiedStrict(p)) return false;
      if (dispoOnly && !p.dispoNow) return false;
      if (Number(minRating) > 0 && Number(p.rating || 0) < Number(minRating)) return false;
      if (maxPrice !== 'all') {
        const cap = Number(maxPrice);
        if (p.priceCdf !== null && p.priceCdf !== undefined && Number.isFinite(Number(p.priceCdf)) && Number(p.priceCdf) > cap) {
          return false;
        }
      }
      if (q) {
        const zonesStr = Array.isArray(p.zones) ? p.zones.join(' ') : '';
        const hay = `${p.name || ''} ${p.profession || ''} ${p.description || ''} ${p.province || ''} ${p.commune || ''} ${p.currentCommune || ''} ${p.quartier || ''} ${zonesStr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const targetCommune = commune !== 'all' ? commune : '';
    const targetProvince = filterProvince !== 'all' ? filterProvince : '';

    if (!targetCommune && !targetProvince) {
      const all = baseFiltered.map((p) => ({
        expert: p,
        distanceKm: haversineDistanceKm(referencePoint, getProviderCoords(p)),
        level: p.dispoNow ? 1 : 2,
        levelNote: '',
      }));
      all.sort((a, b) => {
        if (a.expert.dispoNow && !b.expert.dispoNow) return -1;
        if (!a.expert.dispoNow && b.expert.dispoNow) return 1;
        return sortByDistance ? a.distanceKm - b.distanceKm : 0;
      });
      return { items: all, usedLevel: 1 as 1 | 2 | 3 };
    }

    const level1 = baseFiltered.filter((p) => {
      const pCommune = p.currentCommune || p.commune || 'Gombe';
      const pProv = p.currentProvince || p.province || 'Kinshasa';
      const pZones = Array.isArray(p.zones) ? p.zones : [];
      if (targetProvince && pProv !== targetProvince) return false;
      if (targetCommune && pCommune !== targetCommune && p.commune !== targetCommune && !pZones.includes(targetCommune)) {
        return false;
      }
      return true;
    });

    if (level1.length > 0) {
      const mapped = level1.map((p) => ({
        expert: p,
        distanceKm: haversineDistanceKm(referencePoint, getProviderCoords(p)),
        level: 1,
        levelNote: '',
      }));
      mapped.sort((a, b) => {
        if (a.expert.dispoNow && !b.expert.dispoNow) return -1;
        if (!a.expert.dispoNow && b.expert.dispoNow) return 1;
        return a.distanceKm - b.distanceKm;
      });
      return { items: mapped, usedLevel: 1 as const };
    }

    const neighbors = targetCommune ? getNeighboringCommunes(targetCommune, targetProvince || referenceProvince) : [];
    const level2 = baseFiltered.filter((p) => {
      const pCommune = p.currentCommune || p.commune || 'Gombe';
      const pProv = p.currentProvince || p.province || 'Kinshasa';
      if (targetProvince && pProv !== targetProvince) return false;
      return neighbors.includes(pCommune) || neighbors.includes(p.commune);
    });

    if (level2.length > 0) {
      const mapped = level2.map((p) => ({
        expert: p,
        distanceKm: haversineDistanceKm(referencePoint, getProviderCoords(p)),
        level: 2,
        levelNote: `${tx(lang, 'Commune voisine', 'Commune ya pembeni', 'Neighboring area', 'Eneo la jirani')} (${p.currentCommune || p.commune || 'Gombe'})`,
      }));
      mapped.sort((a, b) => a.distanceKm - b.distanceKm);
      return { items: mapped, usedLevel: 2 as const };
    }

    const level3 = baseFiltered.filter((p) => {
      const pProv = p.currentProvince || p.province || 'Kinshasa';
      return (targetProvince ? pProv === targetProvince : true) || p.canTravel !== false;
    });

    const mapped3 = level3.map((p) => ({
      expert: p,
      distanceKm: haversineDistanceKm(referencePoint, getProviderCoords(p)),
      level: 3,
      levelNote:
        p.canTravel !== false
          ? tx(lang, 'Se déplace dans votre zone', 'Akendaka na esika na yo', 'Travels to your area', 'Husafiri hadi eneo lako')
          : `${tx(lang, 'Province', 'Etuka', 'Province', 'Mkoa')} ${p.province || 'RDC'}`,
    }));
    mapped3.sort((a, b) => a.distanceKm - b.distanceKm);
    return { items: mapped3, usedLevel: 3 as const };
  }, [
    safeExperts,
    keyword,
    departmentId,
    filterProvince,
    commune,
    verifiedOnly,
    dispoOnly,
    minRating,
    maxPrice,
    referencePoint,
    referenceProvince,
    sortByDistance,
    lang,
  ]);

  const handleLeaveDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemandSending(true);
    setDemandSentMsg(null);
    try {
      const res = await api.createDemand({
        query:
          demandNeed.trim() ||
          keyword.trim() ||
          tx(lang, 'Besoin d’un expert NAYOPRO', 'Posa ya moto ya musala NAYOPRO', 'Need a NAYOPRO expert', 'Nahitaji mtaalamu wa NAYOPRO'),
        service: keyword.trim() || undefined,
        province: filterProvince !== 'all' ? filterProvince : referenceProvince,
        commune: commune !== 'all' ? commune : referenceCommune,
        userPhone: demandPhone.trim() || currentUser?.phone,
        userName: currentUser?.name,
        urgent: demandUrgent,
      });
      setDemandSentMsg(
        tx(
          lang,
          `Demande enregistrée ! ${res.pingedCount} expert(s) DISPO à proximité ont été notifiés immédiatement.`,
          `Lisengi ekomami ! Bato ya musala ${res.pingedCount} ya DISPO pembeni bayebisami mbala moko.`,
          `Request saved! ${res.pingedCount} nearby AVAILABLE expert(s) have been notified immediately.`,
          `Ombi limehifadhiwa! Wataalamu ${res.pingedCount} waliopo karibu wamejulishwa mara moja.`
        )
      );
      setDemandNeed('');
    } catch (err) {
      setDemandSentMsg(
        err instanceof Error
          ? err.message
          : tx(lang, 'Erreur lors de l’envoi.', 'Libunga ntango ya kotinda.', 'Error sending request.', 'Hitilafu wakati wa kutuma.')
      );
    } finally {
      setDemandSending(false);
    }
  };

  return (
    <div id="experts" className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6 scroll-mt-24">
      {/* En-tête Experts & Départements & Services */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-[#00C2A8]">
            {tx(
              lang,
              'Experts & Prestataires · Recherche intelligente 3 niveaux · 26 Provinces RDC',
              'Bato ya musala · Boluki ya mayele na bituka 26 ya RDC',
              'Experts & Providers · 3-Level Smart Search · 26 DRC Provinces',
              'Wataalamu & Watoa Huduma · Utafutaji wa Ngazi 3 · Mikoa 26 ya DRC'
            )}
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl mt-1">
            {t.deptsAndServicesTitle} ({safeDepartments.length})
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 max-w-2xl">
            {tx(
              lang,
              'Gratuit pour le client. Explorez les 20 Départements & Services, la liste ou la carte Kinshasa.',
              'Ofele pona client. Tala Departema & Misala 20, liste to carte ya Kinshasa.',
              'Free for clients. Explore all 20 Departments & Services, the directory, or the Kinshasa map.',
              'Bure kwa mteja. Chunguza Idara & Huduma 20, orodha au ramani ya Kinshasa.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setExpError(null);
              setShowExpertModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#00d4b7]"
          >
            <Plus className="w-4 h-4" />
            {tx(lang, 'Devenir Expert', 'Kokoma Expert', 'Become an Expert', 'Kuwa Mtaalamu')}
          </button>
          <button
            type="button"
            onClick={onBecomeExpert}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl border border-white/25 bg-white/10 text-white text-xs font-bold whitespace-nowrap shrink-0 hover:bg-white/20"
          >
            <Wrench className="w-3.5 h-3.5 text-[#FFC107]" />
            NAYO-EX Pro
          </button>
        </div>
      </div>

      {expSuccess && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {expSuccess}
          </span>
          <button type="button" onClick={() => setExpSuccess(null)} className="text-emerald-700 hover:underline">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <SubscriptionStatusWidget
        currentUser={currentUser}
        compact
        contextLabel="Page Expert"
        onRenewSubscription={(planId) => {
          if (onOpenSubscription) onOpenSubscription(planId);
          else onBecomeExpert();
        }}
      />

      {/* Les 20 Départements & Services (Grille 2x2 interactive OU Accordéon complet) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-base sm:text-lg text-[#071A3E] dark:text-white">
              {t.deptsAndServicesTitle} ({safeDepartments.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tx(
                lang,
                'Touchez un élément de Départements & Services pour voir ses métiers et experts actifs',
                'Finika na Departema & Misala pona komona misala na bato ya musala ya sikoyo',
                'Tap any Department & Service to view its trades and active experts',
                'Gusa Idara & Huduma kuona fani na wataalamu waliopo sasa'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-0.5 text-xs font-bold">
              <button
                type="button"
                onClick={() => setDeptDisplayMode('grid')}
                className={`px-2.5 py-1 rounded-lg ${
                  deptDisplayMode === 'grid' ? 'bg-[#071A3E] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tx(lang, 'Grille 2×2', 'Grille 2×2', '2×2 Grid', 'Gridi 2×2')}
              </button>
              <button
                type="button"
                onClick={() => setDeptDisplayMode('accordion')}
                className={`px-2.5 py-1 rounded-lg ${
                  deptDisplayMode === 'accordion' ? 'bg-[#071A3E] text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {tx(lang, 'Liste rapide', 'Liste ya mbangu', 'Quick list', 'Orodha ya haraka')}
              </button>
            </div>
            {(departmentId !== 'all' || keyword) && (
              <button
                type="button"
                onClick={() => {
                  setDepartmentId('all');
                  setKeyword('');
                  setExpandedDeptId(null);
                }}
                className="text-xs font-bold text-[#00C2A8] hover:underline"
              >
                {tx(lang, 'Tout afficher', 'Monisa nyonso', 'Show all', 'Onyesha zote')}
              </button>
            )}
          </div>
        </div>

        {deptDisplayMode === 'grid' ? (
          <DepartmentsServicesBrowser
            departments={safeDepartments}
            providers={safeExperts}
            initialDepartmentId={departmentId !== 'all' ? departmentId : null}
            onSelectProvider={onSelectExpert}
          />
        ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-2 gap-2.5">
          {safeDepartments.map((d) => {
            const active = departmentId === d.id;
            const isExpanded = expandedDeptId === d.id;
            const thumb = d.photoDataUrl || DEPARTMENT_PHOTO_MAP[d.id] || V5_HERO_PHOTOS.plombier;
            const deptTitle = getLocalizedDeptName(d, lang);
            const deptServices = Array.isArray(d.services) ? d.services : [];
            return (
              <div
                key={d.id}
                className={`rounded-xl border transition-colors overflow-hidden ${
                  active
                    ? 'border-[#071A3E] dark:border-[#FFC107] bg-slate-50 dark:bg-slate-800'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setDepartmentId(active ? 'all' : d.id);
                    setExpandedDeptId(isExpanded ? null : d.id);
                  }}
                  className="w-full p-3 flex items-center gap-3 text-left hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  <span
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      active ? 'bg-[#071A3E] text-[#00C2A8]' : 'bg-[#071A3E]/10 dark:bg-white/10 text-[#071A3E] dark:text-[#FFC107]'
                    }`}
                  >
                    <DepartmentIcon iconKey={d.iconKey} className="w-4 h-4" />
                  </span>
                  {!lightMode && (
                    <img
                      src={thumb}
                      alt={deptTitle}
                      className="w-11 h-9 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <p className="font-display font-bold text-xs sm:text-sm text-[#071A3E] truncate">{deptTitle}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {deptServices.length} {tx(lang, 'services disponibles', 'misala ezali', 'available services', 'huduma zilizopo')}
                    </p>
                  </div>
                  {isExpanded ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                  )}
                </button>

                {isExpanded && (
                  <div className="px-3 pb-3 pt-2 border-t border-slate-100 bg-slate-50/70 space-y-2.5">
                    <div className="flex flex-wrap gap-1.5">
                      {deptServices.map((srv) => (
                        <button
                          key={srv}
                          type="button"
                          onClick={() => {
                            setAutreDeptId(null);
                            setDepartmentId(d.id);
                            setKeyword(srv);
                          }}
                          className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition-colors ${
                            keyword.toLowerCase() === String(srv || '').toLowerCase()
                              ? 'bg-[#071A3E] text-white border-[#071A3E]'
                              : 'bg-white text-slate-700 border-slate-200 hover:border-[#00C2A8]'
                          }`}
                        >
                          {getLocalizedService(srv, lang)}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          setDepartmentId(d.id);
                          setAutreDeptId(autreDeptId === d.id ? null : d.id);
                        }}
                        className={`px-2.5 py-1 rounded-lg border text-xs font-black transition-colors ${
                          autreDeptId === d.id
                            ? 'bg-[#FFC107] text-[#071A3E] border-[#071A3E]'
                            : 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200'
                        }`}
                      >
                        + AUTRE (Préciser)
                      </button>
                    </div>

                    {autreDeptId === d.id && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={autreServiceText}
                          onChange={(e) => {
                            setAutreServiceText(e.target.value);
                            setDepartmentId(d.id);
                            setKeyword(e.target.value);
                          }}
                          placeholder={tx(lang, `Précisez votre besoin AUTRE dans ${deptTitle}...`, `Limbola bosɛnga na yo MOSUSU na ${deptTitle}...`, `Specify your OTHER need in ${deptTitle}...`, `Bainisha hitaji lako JINGINE katika ${deptTitle}...`)}
                          className="flex-1 h-9 px-3 rounded-xl border border-amber-300 bg-white text-xs text-slate-900"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            setDepartmentId(d.id);
                            if (autreServiceText.trim()) {
                              setKeyword(autreServiceText.trim());
                            }
                          }}
                          className="h-9 px-3.5 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black whitespace-nowrap"
                        >
                          {tx(lang, 'Rechercher', 'Luka', 'Search', 'Tafuta')}
                        </button>
                      </div>
                    )}

                    {d.id === 'dept-17' && (
                      <div className="pt-2 border-t border-slate-200 space-y-2">
                        <button
                          type="button"
                          onClick={() => setShowIndustrialAJ((s) => !s)}
                          className="text-xs font-extrabold text-[#071A3E] hover:text-[#00C2A8] inline-flex items-center gap-1"
                        >
                          {tx(
                            lang,
                            `Catalogue Industriel Spécial A–J (${INDUSTRIAL_CATALOG_AJ.length} sous-catégories)`,
                            `Catalogue ya Usine A–J (${INDUSTRIAL_CATALOG_AJ.length} biteni)`,
                            `Special Industrial Catalog A–J (${INDUSTRIAL_CATALOG_AJ.length} subcategories)`,
                            `Katalogi Maalum ya Viwanda A–J (sehemu ${INDUSTRIAL_CATALOG_AJ.length})`
                          )}
                          {showIndustrialAJ ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        {showIndustrialAJ && (
                          <div className="space-y-2">
                            {INDUSTRIAL_CATALOG_AJ.map((sub) => (
                              <div key={sub.code} className="bg-white rounded-xl border border-slate-200 p-2.5 space-y-1.5">
                                <p className="text-xs font-bold text-[#071A3E]">{sub.title}</p>
                                <div className="flex flex-wrap gap-1">
                                  {sub.services.map((item) => (
                                    <button
                                      key={item}
                                      type="button"
                                      onClick={() => {
                                        setDepartmentId('dept-17');
                                        setKeyword(item);
                                      }}
                                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-[#00C2A8]/20 text-[11px] font-medium text-slate-800"
                                    >
                                      {getLocalizedService(item, lang)}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        )}
      </section>

      {/* Barre de recherche 2 lettres + Micro + Photo + Filtres */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={keyword}
              onFocus={() => setShowDropdown(true)}
              onChange={(e) => {
                setKeyword(e.target.value);
                setShowDropdown(true);
              }}
              placeholder={tx(
                lang,
                'Tape 2 lettres : Plombier, Maçon, Électricien, Solaire, Goma...',
                'Koma makoma 2 : Plombier, Maçon, Moto ya courant, Solaire, Goma...',
                'Type 2 letters: Plumber, Mason, Electrician, Solar, Goma...',
                'Andika herufi 2: Fundi bomba, Mwashi, Umeme, Sola, Goma...'
              )}
              className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 text-sm focus:border-[#00C2A8] focus:outline-none"
            />
            {showDropdown && liveSuggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-white rounded-2xl border border-slate-200 shadow-xl max-h-72 overflow-y-auto divide-y divide-slate-100">
                {liveSuggestions.map((item, idx) => (
                  <button
                    key={`${item.label}-${idx}`}
                    type="button"
                    onClick={() => {
                      setShowDropdown(false);
                      if (item.expert) {
                        onSelectExpert(item.expert);
                      } else {
                        if (item.deptId) setDepartmentId(item.deptId);
                        setKeyword(item.query);
                      }
                    }}
                    className="w-full text-left px-3.5 py-2 hover:bg-slate-50 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#071A3E] truncate">{item.label}</p>
                      <p className="text-[11px] text-slate-500 truncate">{item.sub}</p>
                    </div>
                    <span className="text-[11px] font-bold text-[#00C2A8] shrink-0">
                      {tx(lang, 'Sélectionner', 'Pona', 'Select', 'Chagua')}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleVoiceSearch}
              className="h-11 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              title={t.voiceSearchBtn}
            >
              <Mic className="w-4 h-4 text-[#00C2A8]" />
              <span className="hidden sm:inline">{t.voiceSearchBtn}</span>
            </button>
            <label
              className="h-11 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
              title={t.photoSearchBtn}
            >
              <Camera className="w-4 h-4 text-[#FFC107]" />
              <span className="hidden sm:inline">{t.photoSearchBtn}</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoProblem}
                className="sr-only"
              />
            </label>
            <button
              type="button"
              onClick={() => setShowFilters((s) => !s)}
              className="lg:hidden inline-flex items-center justify-center gap-1.5 px-3.5 h-11 rounded-xl border border-slate-300 text-xs font-bold text-[#071A3E]"
            >
              <Filter className="w-4 h-4 text-[#00C2A8]" />
              {tx(lang, 'Filtres', 'Filtres', 'Filters', 'Vichujio')}
            </button>
          </div>
        </div>

        {assistMsg && (
          <p className="text-xs font-semibold text-[#071A3E] bg-[#00C2A8]/15 px-3 py-2 rounded-xl">
            {assistMsg}
          </p>
        )}

        {/* Actions transversales rapides */}
        <div className="flex flex-wrap items-center gap-1.5">
          {TRANSVERSAL_ACTIONS.slice(0, 8).map((action) => {
            const isQuickTab =
              action === 'Acheter' ||
              action === 'Vendre' ||
              action === 'Louer' ||
              action === 'Réserver' ||
              action === 'Trouver un expert' ||
              action === 'Demander un devis' ||
              action === 'Trouver un fournisseur' ||
              action === 'Trouver un partenaire';
            const isActiveQuick = isQuickTab && activeQuickAction === action;
            return (
              <button
                key={action}
                type="button"
                onClick={() => {
                  setQuickStatusMsg(null);
                  setSelectedQuickExpert(null);
                  setQuickExpertContactOpen(false);
                  setSelectedSupplierId(null);
                  setContactSupplierId(null);
                  setProposePartnerId(null);
                  if (isQuickTab) {
                    setActiveQuickAction((prev) => (prev === action ? null : action));
                  }
                }}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors ${
                  isActiveQuick
                    ? 'bg-[#071A3E] text-[#FFC107] ring-2 ring-[#00C2A8]'
                    : 'bg-slate-100 hover:bg-[#071A3E] hover:text-white text-[#071A3E]'
                }`}
              >
                {getLocalizedTransversalAction(action, lang)}
              </button>
            );
          })}
        </div>

        {/* Panneaux des boutons Page Expert */}
        {activeQuickAction && (
          <div className="rounded-2xl border border-[#00C2A8]/40 bg-slate-50 dark:bg-slate-800/70 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-slate-700">
              <div className="flex items-center gap-2">
                {activeQuickAction === 'Acheter' && <ShoppingBag className="w-5 h-5 text-[#1490A8]" />}
                {activeQuickAction === 'Vendre' && <Tag className="w-5 h-5 text-[#FFC107]" />}
                {activeQuickAction === 'Louer' && <Home className="w-5 h-5 text-[#00C2A8]" />}
                {activeQuickAction === 'Réserver' && <Calendar className="w-5 h-5 text-[#1490A8]" />}
                {activeQuickAction === 'Trouver un expert' && <Briefcase className="w-5 h-5 text-[#00C2A8]" />}
                {activeQuickAction === 'Demander un devis' && <FileText className="w-5 h-5 text-[#FFC107]" />}
                {activeQuickAction === 'Trouver un fournisseur' && <Building2 className="w-5 h-5 text-[#1490A8]" />}
                {activeQuickAction === 'Trouver un partenaire' && <Handshake className="w-5 h-5 text-[#00C2A8]" />}
                <h3 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white">
                  {activeQuickAction === 'Acheter' && tx(lang, 'Produits à vendre', 'Biloko ya koteka', 'Products for Sale')}
                  {activeQuickAction === 'Vendre' && tx(lang, 'Vendre un produit', 'Teka eloko', 'Sell a Product')}
                  {activeQuickAction === 'Louer' && tx(lang, 'Locations disponibles (Maisons, Voitures, Équipements)', 'Biloko ya kofutela (Ndako, Motuka, Bisaleli)', 'Available Rentals (Houses, Cars, Equipment)')}
                  {activeQuickAction === 'Réserver' && tx(lang, 'Réserver un service ou un créneau', 'Bomba mosala to ngonga', 'Book a Service or Slot')}
                  {activeQuickAction === 'Trouver un expert' && tx(lang, 'Trouver un Expert', 'Luka Expert', 'Find an Expert')}
                  {activeQuickAction === 'Demander un devis' && tx(lang, 'Demander un Devis', 'Senga Devis', 'Request a Quote')}
                  {activeQuickAction === 'Trouver un fournisseur' && tx(lang, 'Trouver un Fournisseur', 'Luka Motindi Biloko', 'Find a Supplier')}
                  {activeQuickAction === 'Trouver un partenaire' && tx(lang, 'Trouver un Partenaire', 'Luka Moninga ya Mosala', 'Find a Partner')}
                </h3>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveQuickAction(null);
                    setQuickStatusMsg(null);
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500"
                  aria-label={tx(lang, 'Fermer', 'Kanga', 'Close')}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {quickStatusMsg && (
              <div
                className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 ${
                  quickStatusMsg.type === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30'
                    : 'bg-red-500/15 text-red-700 dark:text-red-300 border border-red-500/30'
                }`}
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{quickStatusMsg.text}</span>
              </div>
            )}

            {/* 1. ACHETER */}
            {activeQuickAction === 'Acheter' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {safeExpertProducts.map((product) => {
                  const isConfirmed = Boolean(confirmedPurchaseIds[product.id]);
                  return (
                    <div
                      key={product.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col justify-between shadow-sm"
                    >
                      <div>
                        <div className="relative h-40 bg-slate-100 dark:bg-slate-800">
                          <img
                            src={product.photoUrl}
                            alt={product.name}
                            className="w-full h-full object-cover"
                          />
                          {product.isMyProduct && (
                            <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-lg bg-[#FFC107] text-[#071A3E] text-[10px] font-black">
                              Mon annonce
                            </span>
                          )}
                        </div>
                        <div className="p-3.5 space-y-1.5">
                          <h4 className="font-display font-bold text-sm text-[#071A3E] dark:text-white">
                            {product.name}
                          </h4>
                          <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                            {product.description}
                          </p>
                          <div className="pt-1">
                            <p className="font-mono-num font-black text-base text-[#1490A8]">
                              {formatSelectedPrice(product.priceUsd)}
                            </p>
                            <p className="font-mono-num text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                              {formatAllThreeFromUsd(product.priceUsd)}
                            </p>
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 pt-0 space-y-2">
                        {isConfirmed ? (
                          <div className="w-full py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold text-center">
                            {tx(lang, 'Commande confirmée ✓', 'Komande endimami ✓', 'Order confirmed ✓')}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmedPurchaseIds((prev) => ({ ...prev, [product.id]: true }));
                              setQuickStatusMsg({
                                type: 'ok',
                                text: tx(
                                  lang,
                                  `Commande confirmée pour "${product.name}" (${formatSelectedPrice(product.priceUsd)}) — Paiement à la livraison ou Mobile Money en CDF.`,
                                  `Komande endimami mpo na "${product.name}" (${formatSelectedPrice(product.priceUsd)}) — Kofuta na bokabi to Mobile Money na CDF.`,
                                  `Order confirmed for "${product.name}" (${formatSelectedPrice(product.priceUsd)}) — Pay on delivery or CDF Mobile Money.`
                                ),
                              });
                            }}
                            className="w-full py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold transition-colors"
                          >
                            {tx(lang, 'ACHETER', 'SOMBA', 'BUY')}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 2. VENDRE */}
            {activeQuickAction === 'Vendre' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const parsedPrice = parseFloat(sellPriceInput.replace(',', '.'));
                  if (!sellName.trim() || !parsedPrice || parsedPrice <= 0) {
                    setQuickStatusMsg({
                      type: 'err',
                      text: 'Veuillez renseigner le nom du produit et un prix valide.',
                    });
                    return;
                  }
                  const priceUsd =
                    sellPriceCurrency === 'USD'
                      ? parsedPrice
                      : sellPriceCurrency === 'CDF'
                        ? Number((parsedPrice / tauxUSD).toFixed(2))
                        : Number(((parsedPrice * tauxEUR) / tauxUSD).toFixed(2));

                  const newProduct: ExpertMarketProduct = {
                    id: `prod-${Date.now()}`,
                    name: sellName.trim(),
                    priceUsd,
                    description: sellDescription.trim() || 'Produit publié sur NAYOPRO.',
                    photoUrl:
                      sellPhotoUrl ||
                      'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=700&q=80',
                    isMyProduct: true,
                  };
                  onAddExpertProduct?.(newProduct);
                  setSellName('');
                  setSellPriceInput('');
                  setSellDescription('');
                  setSellPhotoUrl('');
                  setActiveQuickAction('Acheter');
                  setQuickStatusMsg({
                    type: 'ok',
                    text: `"${newProduct.name}" publié ! Il apparaît maintenant dans la liste ACHETER.`,
                  });
                }}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Photo du produit
                    </label>
                    <div className="flex items-center gap-3">
                      {sellPhotoUrl && (
                        <img
                          src={sellPhotoUrl}
                          alt="Aperçu"
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      )}
                      <button
                        type="button"
                        onClick={() => sellPhotoInputRef.current?.click()}
                        className="flex-1 h-11 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-[#071A3E] dark:text-white inline-flex items-center justify-center gap-2 hover:border-[#00C2A8]"
                      >
                        <Camera className="w-4 h-4 text-[#00C2A8]" />
                        {sellPhotoUrl ? 'Changer la photo' : 'Choisir une photo'}
                      </button>
                      <input
                        ref={sellPhotoInputRef}
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={async (ev) => {
                          const file = ev.target.files?.[0];
                          if (!file) return;
                          try {
                            const dataUrl = await compressImageFile(file, 900, 0.78);
                            setSellPhotoUrl(dataUrl);
                          } catch {
                            // fallback kept
                          } finally {
                            ev.target.value = '';
                          }
                        }}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Nom du produit *
                    </label>
                    <input
                      type="text"
                      required
                      value={sellName}
                      onChange={(e) => setSellName(e.target.value)}
                      placeholder="Ex: Perceuse sans fil 18V"
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#00C2A8]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Prix *
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        value={sellPriceInput}
                        onChange={(e) => setSellPriceInput(e.target.value)}
                        placeholder="Ex: 25"
                        className="flex-1 h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold outline-none focus:border-[#00C2A8]"
                      />
                      <select
                        value={sellPriceCurrency}
                        onChange={(e) => setSellPriceCurrency(e.target.value as CurrencyCode)}
                        className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-extrabold"
                      >
                        <option value="USD">$</option>
                        <option value="CDF">CDF</option>
                        <option value="EUR">€</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Description
                    </label>
                    <input
                      type="text"
                      value={sellDescription}
                      onChange={(e) => setSellDescription(e.target.value)}
                      placeholder="État, garantie, quartier de retrait..."
                      className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#00C2A8]"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FFC107] hover:opacity-90 text-[#071A3E] font-display font-black text-xs shadow-sm"
                  >
                    <PlusCircle className="w-4 h-4" />
                    PUBLIER
                  </button>
                </div>
              </form>
            )}

            {/* 3. LOUER */}
            {activeQuickAction === 'Louer' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {RENTAL_CATALOG_ITEMS.map((item) => {
                  const days = rentalDaysById[item.id] ?? 1;
                  const totalUsd = item.pricePerDayUsd * days;
                  const isRented = Boolean(confirmedRentalIds[item.id]);
                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden flex flex-col justify-between shadow-sm"
                    >
                      <div>
                        <div className="relative h-36 bg-slate-100 dark:bg-slate-800">
                          <img src={item.photoUrl} alt={item.name} className="w-full h-full object-cover" />
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-lg bg-[#071A3E]/85 text-white text-[10px] font-bold">
                            {item.category}
                          </span>
                        </div>
                        <div className="p-3.5 space-y-1.5">
                          <h4 className="font-display font-bold text-sm text-[#071A3E] dark:text-white">
                            {item.name}
                          </h4>
                          <p className="text-[11px] text-slate-500">{item.location}</p>
                          <p className="font-mono-num font-black text-sm text-[#1490A8]">
                            {formatSelectedPrice(item.pricePerDayUsd)} / jour
                          </p>
                          <p className="font-mono-num text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                            {formatAllThreeFromUsd(item.pricePerDayUsd)} / jour
                          </p>
                          <div className="pt-1 flex items-center gap-2 text-xs">
                            <span className="text-slate-600 dark:text-slate-300 font-semibold">Durée :</span>
                            <select
                              value={days}
                              onChange={(e) =>
                                setRentalDaysById((prev) => ({ ...prev, [item.id]: Number(e.target.value) }))
                              }
                              className="h-8 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold"
                            >
                              <option value={1}>1 jour</option>
                              <option value={2}>2 jours</option>
                              <option value={3}>3 jours</option>
                              <option value={7}>7 jours</option>
                            </select>
                          </div>
                        </div>
                      </div>

                      <div className="p-3.5 pt-0">
                        {isRented ? (
                          <div className="w-full py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold text-center">
                            Location confirmée ({days} j)
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmedRentalIds((prev) => ({ ...prev, [item.id]: true }));
                              setQuickStatusMsg({
                                type: 'ok',
                                text: tx(
                                  lang,
                                  `Location confirmée : ${item.name} (${days} jour(s)) · ${formatSelectedPrice(totalUsd)} — Paiement en Francs Congolais sur place / M-Pesa.`,
                                  `Kofutela endimami : ${item.name} (mikolo ${days}) · ${formatSelectedPrice(totalUsd)} — Kofuta na Francs Congolais.`,
                                  `Rental confirmed: ${item.name} (${days} day(s)) · ${formatSelectedPrice(totalUsd)} — Pay in Congolese Francs.`
                                ),
                              });
                            }}
                            className="w-full py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] text-xs font-black transition-colors"
                          >
                            {tx(lang, 'LOUER', 'FUTELA', 'RENT')} ({formatSelectedPrice(totalUsd)})
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 4. RÉSERVER */}
            {activeQuickAction === 'Réserver' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const selectedOpt =
                    RESERVATION_OPTIONS.find((o) => o.label === reserveItem) || RESERVATION_OPTIONS[0];
                  const confirmText = tx(
                    lang,
                    `Réservation confirmée : ${selectedOpt.label} le ${reserveDate} pour ${reservePeople} personne(s).`,
                    `Kobomba endimami : ${selectedOpt.label} mokolo ya ${reserveDate} mpo na bato ${reservePeople}.`,
                    `Booking confirmed: ${selectedOpt.label} on ${reserveDate} for ${reservePeople} person(s).`
                  );
                  setReservationConfirmedMsg(confirmText);
                  setQuickStatusMsg({ type: 'ok', text: confirmText });
                }}
                className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-4"
              >
                {reservationConfirmedMsg && (
                  <div className="p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Réservation confirmée — {reservationConfirmedMsg}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Quoi réserver *
                    </label>
                    <select
                      value={reserveItem}
                      onChange={(e) => {
                        setReserveItem(e.target.value);
                        setReservationConfirmedMsg(null);
                      }}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                    >
                      {RESERVATION_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.label}>
                          {opt.label} — {formatSelectedPrice(opt.priceUsd)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={reserveDate}
                      onChange={(e) => setReserveDate(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Nombre de personnes *
                    </label>
                    <div className="relative">
                      <Users className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        required
                        value={reservePeople}
                        onChange={(e) => setReservePeople(Math.max(1, Number(e.target.value) || 1))}
                        className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold"
                      />
                    </div>
                  </div>
                </div>

                {(() => {
                  const selectedOpt =
                    RESERVATION_OPTIONS.find((o) => o.label === reserveItem) || RESERVATION_OPTIONS[0];
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div>
                        <p className="text-xs font-bold text-slate-500">Montant de la réservation :</p>
                        <p className="font-mono-num font-black text-base text-[#1490A8]">
                          {formatSelectedPrice(selectedOpt.priceUsd)}{' '}
                          <span className="text-[11px] font-semibold text-slate-500">
                            ({formatAllThreeFromUsd(selectedOpt.priceUsd)})
                          </span>
                        </p>
                      </div>
                      <button
                        type="submit"
                        className="px-6 py-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-display font-black text-xs shadow-sm"
                      >
                        RÉSERVER
                      </button>
                    </div>
                  );
                })()}
              </form>
            )}

            {/* 5. TROUVER UN EXPERT */}
            {activeQuickAction === 'Trouver un expert' && (
              <div className="space-y-4">
                {selectedQuickExpert ? (
                  <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-4">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedQuickExpert(null);
                        setQuickExpertContactOpen(false);
                      }}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1490A8] hover:underline"
                    >
                      <ArrowLeft className="w-4 h-4" />
                      Retour à la liste des experts
                    </button>

                    <div className="flex flex-col sm:flex-row items-start gap-4">
                      {selectedQuickExpert.avatarDataUrl || selectedQuickExpert.photoUrl ? (
                        <img
                          src={selectedQuickExpert.avatarDataUrl || selectedQuickExpert.photoUrl}
                          alt={selectedQuickExpert.name}
                          className="w-20 h-20 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <ExpertAvatar name={selectedQuickExpert.name} avatarKey={selectedQuickExpert.avatarKey} size="lg" />
                      )}
                      <div className="flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h4 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                            {selectedQuickExpert.name || 'Expert NAYOPRO'}
                          </h4>
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-xs font-extrabold text-amber-700 dark:text-amber-300">
                            <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                            {Number(selectedQuickExpert.rating || 0) > 0 ? Number(selectedQuickExpert.rating).toFixed(1) : 'Nouveau'} ({Number(selectedQuickExpert.reviewCount) || 0} avis)
                          </span>
                        </div>
                        <p className="text-sm font-bold text-[#00C2A8]">{selectedQuickExpert.profession || 'Prestataire'}</p>
                        <p className="text-xs text-slate-500 flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-[#1490A8]" />
                          {selectedQuickExpert.province || 'Kinshasa'} · {selectedQuickExpert.currentCommune || selectedQuickExpert.commune || 'Gombe'}
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-1">
                          {selectedQuickExpert.description || ''}
                        </p>
                        <div className="pt-1">
                          {Number(selectedQuickExpert.priceCdf) > 0 ? (
                            <p className="font-mono-num font-black text-sm text-[#1490A8]">
                              Tarif : {formatSelectedPrice(Number(selectedQuickExpert.priceCdf) / tauxUSD)}{' '}
                              <span className="text-[11px] font-semibold text-slate-500">
                                ({formatAllThreeFromUsd(Number(selectedQuickExpert.priceCdf) / tauxUSD)})
                              </span>
                            </p>
                          ) : (
                            <p className="font-mono-num font-bold text-sm text-[#071A3E] dark:text-white">
                              Tarif : {selectedQuickExpert.priceLabel || 'Sur devis'}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => setQuickExpertContactOpen((v) => !v)}
                        className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-display font-black text-xs inline-flex items-center justify-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4 text-[#FFC107]" />
                        CONTACTER
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuoteTargetExpertName(selectedQuickExpert.name);
                          setQuoteWhat(`${selectedQuickExpert.profession} — ${selectedQuickExpert.name}`);
                          setQuickStatusMsg(null);
                          setActiveQuickAction('Demander un devis');
                        }}
                        className="flex-1 min-w-[160px] py-3 px-4 rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] font-display font-black text-xs inline-flex items-center justify-center gap-2"
                      >
                        <FileText className="w-4 h-4" />
                        DEMANDER UN DEVIS
                      </button>
                    </div>

                    {quickExpertContactOpen && (
                      <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#071A3E] dark:text-white">
                            {hasCardPhone(selectedQuickExpert.whatsapp || selectedQuickExpert.phone)
                              ? `Téléphone : ${selectedQuickExpert.whatsapp || selectedQuickExpert.phone}`
                              : 'Contact via la plateforme NAYOPRO'}
                          </span>
                          {hasCardPhone(selectedQuickExpert.whatsapp || selectedQuickExpert.phone) && (
                            <a
                              href={getContactGoUrl(
                                'provider',
                                selectedQuickExpert.id,
                                'whatsapp',
                                `Bonjour ${selectedQuickExpert.name}, je vous contacte via NAYOPRO pour ${selectedQuickExpert.profession}.`,
                                'experts-quick'
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold text-[11px]"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              Ouvrir WhatsApp
                            </a>
                          )}
                        </div>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={quickExpertContactMsg}
                            onChange={(e) => setQuickExpertContactMsg(e.target.value)}
                            placeholder={`Écrire un message à ${selectedQuickExpert.name}...`}
                            className="flex-1 h-10 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              setQuickStatusMsg({
                                type: 'ok',
                                text: `Message envoyé à ${selectedQuickExpert.name} (${selectedQuickExpert.profession}) !`,
                              });
                              setQuickExpertContactMsg('');
                              setQuickExpertContactOpen(false);
                            }}
                            className="px-4 h-10 rounded-xl bg-[#1490A8] text-white text-xs font-extrabold"
                          >
                            Envoyer
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={quickExpertSearch}
                        onChange={(e) => setQuickExpertSearch(e.target.value)}
                        placeholder={tx(lang, 'Rechercher un expert ou métier (ex: Plombier, Maçon, Électricien...)', 'Luka expert to mosala (ndakisa: Plombier, Maçon...)', 'Search an expert or trade (e.g. Plumber, Mason, Electrician...)', 'Tafuta mtaalamu au kazi (mf. Fundi bomba, Mwashi...)')}
                        className="w-full h-11 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm outline-none focus:border-[#00C2A8]"
                      />
                    </div>

                    {quickFilteredExperts.length === 0 ? (
                      <div className="p-6 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-500">
                        {tx(lang, `Aucun expert trouvé pour « ${quickExpertSearch} ». Essayez Plombier, Maçon ou Électricien.`, `Expert amonani te mpo na « ${quickExpertSearch} ».`, `No expert found for "${quickExpertSearch}". Try Plumber, Mason or Electrician.`, `Hakuna mtaalamu aliyepatikana kwa "${quickExpertSearch}".`)}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {quickFilteredExperts.map((exp) => (
                          <button
                            key={exp.id}
                            type="button"
                            onClick={() => {
                              setSelectedQuickExpert(exp);
                              setQuickExpertContactOpen(false);
                            }}
                            className="text-left bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 hover:border-[#00C2A8] transition-colors flex flex-col justify-between gap-3 shadow-sm"
                          >
                            <div className="flex items-start gap-3">
                              {exp.avatarDataUrl || exp.photoUrl ? (
                                <img
                                  src={exp.avatarDataUrl || exp.photoUrl}
                                  alt={exp.name}
                                  className="w-14 h-14 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                                />
                              ) : (
                                <ExpertAvatar name={exp.name} avatarKey={exp.avatarKey} size="md" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <h4 className="font-display font-bold text-sm text-[#071A3E] dark:text-white truncate">
                                    {exp.name || 'Expert NAYOPRO'}
                                  </h4>
                                  {Number(exp.reviewCount || 0) > 0 && Number(exp.rating || 0) > 0 && (
                                    <span className="inline-flex items-center gap-0.5 text-xs font-bold text-amber-600 shrink-0">
                                      <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                                      {Number(exp.rating).toFixed(1)}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs font-bold text-[#00C2A8] truncate">{exp.profession || 'Prestataire'}</p>
                                <p className="text-[11px] text-slate-500 truncate">
                                  {exp.province || 'Kinshasa'} · {exp.currentCommune || exp.commune || 'Gombe'}
                                </p>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                              <span className="font-mono-num font-black text-xs text-[#1490A8]">
                                {Number(exp.priceCdf) > 0
                                  ? formatSelectedPrice(Number(exp.priceCdf) / tauxUSD)
                                  : exp.priceLabel || 'Sur devis'}
                              </span>
                              <span className="text-[11px] font-extrabold text-[#071A3E] dark:text-[#FFC107]">
                                Voir profil →
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* 6. DEMANDER UN DEVIS */}
            {activeQuickAction === 'Demander un devis' && (
              <div
                data-nayopro-busy={quoteWhat.trim() || quoteDesc.trim() ? 'true' : undefined}
                className="space-y-4"
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!quoteWhat.trim()) {
                      setQuickStatusMsg({
                        type: 'err',
                        text: 'Veuillez indiquer ce que vous voulez (ex: Réparer ma plomberie).',
                      });
                      return;
                    }
                    const parsedBudget = parseFloat(quoteBudgetInput.replace(',', '.')) || 0;
                    const budgetUsd =
                      quoteBudgetCurrency === 'USD'
                        ? parsedBudget
                        : quoteBudgetCurrency === 'CDF'
                          ? Number((parsedBudget / tauxUSD).toFixed(2))
                          : Number(((parsedBudget * tauxEUR) / tauxUSD).toFixed(2));
                    const budgetDisplay =
                      parsedBudget > 0 ? formatSelectedPrice(budgetUsd) : 'À définir';

                    const newQuote: QuickQuoteRequest = {
                      id: `devis-${Date.now()}`,
                      what: quoteWhat.trim(),
                      description: quoteDesc.trim() || 'Aucune précision supplémentaire.',
                      budgetUsd,
                      budgetDisplay,
                      date: quoteDate,
                      city: quoteCity.trim() || 'Kinshasa',
                      targetExpertName: quoteTargetExpertName || undefined,
                      status: 'Demande envoyée aux experts',
                      createdAt: 'À l’instant',
                    };
                    setQuickQuoteRequests((prev) => [newQuote, ...prev]);
                    setQuickStatusMsg({
                      type: 'ok',
                      text: 'Demande envoyée aux experts',
                    });

                    api
                      .createDemand({
                        query: newQuote.what,
                        service: newQuote.what,
                        province: referenceProvince,
                        commune: newQuote.city,
                        userPhone: currentUser?.phone,
                        userName: currentUser?.name,
                        urgent: true,
                      })
                      .catch(() => {});

                    setQuoteWhat('');
                    setQuoteDesc('');
                    setQuoteBudgetInput('');
                    setQuoteTargetExpertName('');
                  }}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-4"
                >
                  {quoteTargetExpertName && (
                    <div className="p-2.5 rounded-xl bg-[#00C2A8]/15 text-xs font-bold text-[#071A3E] dark:text-[#00C2A8]">
                      Devis ciblé pour : {quoteTargetExpertName}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Que voulez-vous ? *
                      </label>
                      <input
                        type="text"
                        required
                        value={quoteWhat}
                        onChange={(e) => setQuoteWhat(e.target.value)}
                        placeholder="Ex: Réparer ma plomberie"
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#00C2A8]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Budget
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="number"
                          step="any"
                          min="0"
                          value={quoteBudgetInput}
                          onChange={(e) => setQuoteBudgetInput(e.target.value)}
                          placeholder="Ex: 50"
                          className="flex-1 h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold outline-none focus:border-[#00C2A8]"
                        />
                        <select
                          value={quoteBudgetCurrency}
                          onChange={(e) => setQuoteBudgetCurrency(e.target.value as CurrencyCode)}
                          className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-extrabold"
                        >
                          <option value="USD">$</option>
                          <option value="CDF">CDF</option>
                          <option value="EUR">€</option>
                        </select>
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                      Description
                    </label>
                    <textarea
                      rows={3}
                      value={quoteDesc}
                      onChange={(e) => setQuoteDesc(e.target.value)}
                      placeholder="Expliquez les travaux souhaités, dimensions, urgence..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#00C2A8]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Date souhaitée
                      </label>
                      <input
                        type="date"
                        value={quoteDate}
                        onChange={(e) => setQuoteDate(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                        Ville
                      </label>
                      <input
                        type="text"
                        value={quoteCity}
                        onChange={(e) => setQuoteCity(e.target.value)}
                        placeholder="Ex: Kinshasa, Lubumbashi, Goma..."
                        className="w-full h-11 px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm outline-none focus:border-[#00C2A8]"
                      />
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-display font-black text-xs shadow-sm"
                    >
                      <Send className="w-4 h-4 text-[#00C2A8]" />
                      ENVOYER MA DEMANDE
                    </button>
                  </div>
                </form>

                {quickQuoteRequests.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">
                      Demandes envoyées ({quickQuoteRequests.length})
                    </h4>
                    <div className="space-y-2">
                      {quickQuoteRequests.map((req) => (
                        <div
                          key={req.id}
                          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="space-y-1">
                            <p className="font-display font-bold text-sm text-[#071A3E] dark:text-white">
                              {req.what}
                            </p>
                            <p className="text-xs text-slate-600 dark:text-slate-300">{req.description}</p>
                            <p className="text-[11px] font-semibold text-slate-500">
                              Budget : {req.budgetUsd > 0 ? formatSelectedPrice(req.budgetUsd) : req.budgetDisplay} · Date : {req.date} · Ville : {req.city}
                            </p>
                          </div>
                          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {req.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 7. TROUVER UN FOURNISSEUR */}
            {activeQuickAction === 'Trouver un fournisseur' && (
              <div className="space-y-4">
                {selectedSupplierId ? (
                  (() => {
                    const supplier = quickSuppliersList.find((s) => s.id === selectedSupplierId);
                    if (!supplier) return null;
                    return (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedSupplierId(null)}
                            className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#1490A8] hover:underline"
                          >
                            <ArrowLeft className="w-4 h-4" />
                            Retour aux fournisseurs
                          </button>
                          <span className="text-xs font-bold text-[#071A3E] dark:text-white">
                            Produits de : {supplier.name} ({supplier.city})
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {supplier.products.map((prod) => (
                            <div
                              key={prod.id}
                              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm"
                            >
                              <div className="h-36 bg-slate-100 dark:bg-slate-800">
                                <img src={prod.photoUrl} alt={prod.name} className="w-full h-full object-cover" />
                              </div>
                              <div className="p-3.5 space-y-1">
                                <h5 className="font-display font-bold text-sm text-[#071A3E] dark:text-white">
                                  {prod.name}
                                </h5>
                                <p className="text-[11px] text-slate-500">Unité : {prod.unit}</p>
                                <p className="font-mono-num font-black text-base text-[#1490A8]">
                                  {formatSelectedPrice(prod.priceUsd)}
                                </p>
                                <p className="font-mono-num text-[11px] font-semibold text-slate-500">
                                  {formatAllThreeFromUsd(prod.priceUsd)}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })()
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {quickSuppliersList.map((supplier) => {
                      const isContacting = contactSupplierId === supplier.id;
                      return (
                        <div
                          key={supplier.id}
                          className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3 shadow-sm"
                        >
                          <div className="space-y-1">
                            <div className="flex items-start justify-between gap-2">
                              <h4 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">
                                {supplier.name}
                              </h4>
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#1490A8]/10 text-[#1490A8] text-[11px] font-bold shrink-0">
                                <Package className="w-3 h-3" />
                                {supplier.products.length} produit(s)
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300">
                              <span className="font-bold">Vend :</span> {supplier.sells}
                            </p>
                            <p className="text-xs text-slate-500 flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                              {supplier.city}
                            </p>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setSelectedSupplierId(supplier.id)}
                              className="py-2.5 px-3 rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] text-xs font-black transition-colors"
                            >
                              VOIR SES PRODUITS
                            </button>
                            <button
                              type="button"
                              onClick={() => setContactSupplierId(isContacting ? null : supplier.id)}
                              className="py-2.5 px-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold transition-colors"
                            >
                              CONTACTER
                            </button>
                          </div>

                          {isContacting && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                                Tél : {supplier.phone}
                              </p>
                              <div className="flex gap-2">
                                <input
                                  type="text"
                                  value={supplierContactMsg}
                                  onChange={(e) => setSupplierContactMsg(e.target.value)}
                                  placeholder={`Message pour ${supplier.name}...`}
                                  className="flex-1 h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    setQuickStatusMsg({
                                      type: 'ok',
                                      text: `Message envoyé au fournisseur ${supplier.name} !`,
                                    });
                                    setSupplierContactMsg('');
                                    setContactSupplierId(null);
                                  }}
                                  className="px-3.5 h-9 rounded-xl bg-[#1490A8] text-white text-xs font-bold"
                                >
                                  Envoyer
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* 8. TROUVER UN PARTENAIRE */}
            {activeQuickAction === 'Trouver un partenaire' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {quickPartnersList.map((partner) => {
                  const isProposing = proposePartnerId === partner.id;
                  const alreadySent = Boolean(partnerProposalSentIds[partner.id]);
                  return (
                    <div
                      key={partner.id}
                      className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col justify-between gap-3 shadow-sm"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">
                            {partner.name}
                          </h4>
                          <span className="px-2.5 py-0.5 rounded-lg bg-[#FFC107]/20 text-[#071A3E] dark:text-[#FFC107] text-[10px] font-black shrink-0">
                            {partner.domain}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          <span className="font-bold">Ce qu&apos;il cherche :</span> {partner.lookingFor}
                        </p>
                      </div>

                      {alreadySent ? (
                        <div className="w-full py-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-extrabold text-center">
                          Proposition de partenariat envoyée ✓
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setProposePartnerId(isProposing ? null : partner.id)}
                          className="w-full py-2.5 px-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold transition-colors"
                        >
                          PROPOSER UN PARTENARIAT
                        </button>
                      )}

                      {isProposing && !alreadySent && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            setPartnerProposalSentIds((prev) => ({ ...prev, [partner.id]: true }));
                            setQuickStatusMsg({
                              type: 'ok',
                              text: `Proposition de partenariat envoyée à ${partner.name} !`,
                            });
                            setPartnerProposalText('');
                            setProposePartnerId(null);
                          }}
                          className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2"
                        >
                          <input
                            type="text"
                            required
                            value={partnerProposalName}
                            onChange={(e) => setPartnerProposalName(e.target.value)}
                            placeholder="Votre nom ou entreprise"
                            className="w-full h-9 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                          />
                          <textarea
                            rows={2}
                            required
                            value={partnerProposalText}
                            onChange={(e) => setPartnerProposalText(e.target.value)}
                            placeholder={`Décrivez votre proposition pour ${partner.name}...`}
                            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                          />
                          <button
                            type="submit"
                            className="w-full py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black"
                          >
                            Envoyer la proposition
                          </button>
                        </form>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        <div className={`space-y-3 ${showFilters ? '' : 'hidden lg:block'}`}>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-end">
            <DrcLocationFields
              province={filterProvince}
              commune={commune}
              onChangeProvince={setFilterProvince}
              onChangeCommune={setCommune}
              provinceLabel={tx(lang, 'Province (RDC)', 'Etuka (RDC)', 'Province (DRC)', 'Mkoa (DRC)')}
              communeLabel={tx(lang, 'Ville / Commune', 'Engumba / Commune', 'City / Area', 'Mji / Eneo')}
              compact
              includeAllOption
            />
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <select
                value={maxPrice}
                onChange={(e) => setMaxPrice(e.target.value)}
                className="h-10 rounded-xl border border-slate-300 px-3 text-xs bg-white"
              >
                <option value="all">{tx(lang, 'Tout tarif', 'Talo nyonso', 'Any price', 'Bei yoyote')}</option>
                <option value="50000">≤ {formatPrimary(50000)}</option>
                <option value="150000">≤ {formatPrimary(150000)}</option>
                <option value="350000">≤ {formatPrimary(350000)}</option>
              </select>

              <select
                value={minRating}
                onChange={(e) => setMinRating(e.target.value)}
                className="h-10 rounded-xl border border-slate-300 px-3 text-xs bg-white"
              >
                <option value="0">{tx(lang, 'Toutes notes', 'Manzoto nyonso', 'All ratings', 'Ukadiriaji wote')}</option>
                <option value="4.5">4.5+ ★</option>
                <option value="4.8">4.8+ ★</option>
              </select>

              <label className="h-10 rounded-xl border border-slate-300 px-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={dispoOnly}
                  onChange={(e) => setDispoOnly(e.target.checked)}
                  className="accent-[#10B981] w-4 h-4"
                />
                {tx(lang, 'DISPO', 'AZALI', 'AVAILABLE', 'YUKO HAPA')}
              </label>

              <label className="h-10 rounded-xl border border-slate-300 px-2.5 flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="accent-[#00C2A8] w-4 h-4"
                />
                {t.verifiedBadgeLabel}
              </label>
            </div>
          </div>
        </div>

        {/* Barre GPS + Bascule Liste / Carte */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRequestGps}
              disabled={gpsStatus === 'loading'}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors ${
                gpsStatus === 'ok'
                  ? 'bg-[#00C2A8]/20 text-[#071A3E] border border-[#00C2A8]'
                  : 'bg-[#071A3E] text-white hover:bg-[#0A2A5E]'
              }`}
            >
              <Navigation className="w-3.5 h-3.5 text-[#00C2A8]" />
              {gpsStatus === 'loading'
                ? tx(lang, 'Localisation...', 'Boluki esika...', 'Locating...', 'Inatafuta eneo...')
                : gpsStatus === 'ok'
                  ? tx(lang, 'Position GPS active ✓', 'GPS ezali kosala ✓', 'GPS position active ✓', 'Mahali pa GPS panafanya kazi ✓')
                  : tx(lang, 'Près de moi (GPS)', 'Pembeni na ngai (GPS)', 'Near me (GPS)', 'Karibu nami (GPS)')}
            </button>

            {!userGps && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
                <select
                  value={referenceProvince}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    onChangeReferenceProvince(nextProv);
                    const nextCities = DRC_PROVINCE_CITIES[nextProv] || [];
                    if (nextCities.length > 0) onChangeReferenceCommune(nextCities[0]);
                  }}
                  className="h-9 rounded-xl border border-slate-300 px-2.5 text-xs font-semibold text-[#071A3E] bg-white"
                  aria-label={tx(lang, 'Province de départ', 'Etuka ya ebandeli', 'Starting province', 'Mkoa wa kuanzia')}
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={availableCitiesForRef.includes(referenceCommune) ? referenceCommune : availableCitiesForRef[0] || referenceCommune}
                  onChange={(e) => onChangeReferenceCommune(e.target.value)}
                  className="h-9 rounded-xl border border-slate-300 px-2.5 text-xs font-semibold text-[#071A3E] bg-white"
                  aria-label={tx(lang, 'Commune de départ', 'Commune ya ebandeli', 'Starting area', 'Eneo la kuanzia')}
                >
                  {availableCitiesForRef.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#071A3E] cursor-pointer">
              <input
                type="checkbox"
                checked={sortByDistance}
                onChange={(e) => setSortByDistance(e.target.checked)}
                className="accent-[#00C2A8] w-4 h-4"
              />
              {tx(lang, 'Plus proches d’abord', 'Baoyo bazali pembeni liboso', 'Closest first', 'Walio karibu kwanza')}
            </label>

            <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
              {(
                [
                  { id: 'both', label: tx(lang, 'Carte + Liste', 'Carte + Liste', 'Map + List', 'Ramani + Orodha') },
                  { id: 'map', label: tx(lang, 'Voir la carte', 'Tala carte', 'View map', 'Ona ramani') },
                  { id: 'list', label: tx(lang, 'Voir la liste', 'Tala liste', 'View list', 'Ona orodha') },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  className={`px-3 py-1.5 rounded-lg transition-colors whitespace-nowrap ${
                    viewMode === v.id ? 'bg-[#071A3E] text-white' : 'text-slate-600 hover:text-[#071A3E]'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {smartRanked.usedLevel === 2 && smartRanked.items.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8]/40 text-xs font-bold text-[#071A3E]">
          {tx(
            lang,
            `Aucun expert trouvé directement dans ${commune} — voici les experts disponibles dans les communes voisines :`,
            `Moto ya musala amonani te na ${commune} — tala bato ya musala na ba communes ya pembeni :`,
            `No expert found directly in ${commune} — here are experts available in neighboring areas:`,
            `Hakuna mtaalamu aliyepatikana moja kwa moja katika ${commune} — hawa hapa wataalamu wa maeneo jirani:`
          )}
        </div>
      )}
      {smartRanked.usedLevel === 3 && smartRanked.items.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950">
          {tx(
            lang,
            'Élargi à toute votre province et aux experts mobiles prêts à se déplacer vers vous :',
            'Epanzami na etuka mobimba mpe epai ya bato ya musala oyo bakendaka bisika nyonso :',
            'Expanded to your entire province and mobile experts ready to travel to you:',
            'Imepanuliwa kwa mkoa wako wote na wataalamu wanaoweza kusafiri hadi ulipo:'
          )}
        </div>
      )}

      {/* Liste des Experts (Affichée en premier) */}
      {viewMode !== 'map' && (
        <>
          {smartRanked.items.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 text-center space-y-3 shadow-sm">
              <p className="font-display font-bold text-sm sm:text-base text-[#071A3E] dark:text-white">
                {tx(
                  lang,
                  `Aucun expert pour le moment à ${commune !== 'all' ? commune : referenceCommune || 'Gombe'} - Clique ici pour laisser ta demande à NAYOPRO`,
                  `Expert azali nanu te na ${commune !== 'all' ? commune : referenceCommune || 'Gombe'} - Finika awa mpo na kotika bosɛnga na NAYOPRO`,
                  `No expert available right now in ${commune !== 'all' ? commune : referenceCommune || 'Gombe'} - Click here to leave your request with NAYOPRO`,
                  `Hakuna mtaalamu kwa sasa katika ${commune !== 'all' ? commune : referenceCommune || 'Gombe'} - Bofya hapa kuacha ombi lako kwa NAYOPRO`
                )}
              </p>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('leave-demand-section')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs hover:bg-emerald-400 shadow-sm"
              >
                {tx(lang, 'Laisser ma demande à NAYOPRO', 'Tika bosɛnga na ngai na NAYOPRO', 'Leave my request with NAYOPRO', 'Acha ombi langu kwa NAYOPRO')}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {smartRanked.items.map(({ expert, distanceKm, levelNote }) => {
                const safeName = expert.name || 'Expert NAYOPRO';
                const safeProfession = expert.profession || 'Prestataire';
                const safeCommune = expert.commune || 'Gombe';
                const safeRating = Number(expert.rating || 0);
                const provText = expert.province ? `${expert.province} · ` : '';
                const currentZone = expert.currentCommune || safeCommune;
                const residenceLine =
                  expert.currentCommune && expert.currentCommune !== safeCommune
                    ? `${tx(lang, 'Actuellement à :', 'Azali sikoyo na :', 'Currently in:', 'Sasa yupo:')} ${expert.currentCommune} · ${tx(lang, 'Habite à :', 'Afandaka na :', 'Lives in:', 'Anaishi:')} ${safeCommune}`
                    : `${provText}${currentZone}${expert.quartier ? ` · ${tx(lang, 'Quartier', 'Quartier', 'Neighborhood', 'Mtaa')} ${expert.quartier}` : ''}`;
                const estMinutes = estimateDrivingMinutes(distanceKm);
                const isVerifiedL2 = isExpertVerifiedStrict(expert);
                const isBusy = expert.availability === 'Occupé';
                const realPhoto = !failedExpertPhotos[expert.id] ? expert.avatarDataUrl || expert.photoUrl : undefined;
                const rawWhatsapp = expert.whatsapp || expert.phone || '';
                const hasDirectPhone = hasCardPhone(rawWhatsapp);
                const waDisplay = formatWhatsappDisplay(rawWhatsapp);
                const pubDateLabel = formatPubDate(expert.createdAt);
                const waContactUrl = hasDirectPhone
                  ? buildCardWhatsappUrl(
                      rawWhatsapp,
                      tx(
                        lang,
                        `Bonjour ${safeName}, je vous contacte via NAYOPRO pour ${safeProfession}.`,
                        `Mbote ${safeName}, nabengi yo na nzela ya NAYOPRO mpo na ${safeProfession}.`,
                        `Hello ${safeName}, I am contacting you via NAYOPRO for ${safeProfession}.`,
                        `Habari ${safeName}, nawasiliana nawe kupitia NAYOPRO kwa ${safeProfession}.`
                      )
                    )
                  : '';

                return (
                  <div
                    key={expert.id}
                    className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col justify-between gap-3.5 hover:border-[#00C2A8] transition-colors shadow-sm"
                  >
                    <div>
                      <div className="flex items-start gap-3.5">
                        {!lightMode &&
                          (realPhoto ? (
                            <img
                              src={realPhoto}
                              alt={safeName}
                              referrerPolicy="no-referrer"
                              onError={() => setFailedExpertPhotos((prev) => ({ ...prev, [expert.id]: true }))}
                              className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-slate-200 dark:border-slate-700 bg-slate-100"
                            />
                          ) : (
                            <ExpertAvatar name={safeName} avatarKey={expert.avatarKey} size="md" />
                          ))}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                              {safeName}
                            </h3>
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-[#071A3E] dark:text-amber-300 font-mono-num shrink-0">
                              <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                              {Number.isFinite(safeRating) && safeRating > 0 ? safeRating.toFixed(1) : tx(lang, 'Nouveau', 'Ya sika', 'New', 'Mpya')}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-[#071A3E] dark:text-[#00C2A8] truncate">
                            {safeProfession}
                            {isBusy ? (
                              <span className="ml-1.5 text-[11px] font-extrabold text-red-600 dark:text-red-400">
                                · {t.busyBadgeLabel}
                              </span>
                            ) : expert.dispoNow ? (
                              <span className="ml-1.5 text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400">
                                · {tx(lang, 'DISPO', 'AZALI', 'AVAILABLE', 'YUKO')}
                              </span>
                            ) : null}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                              <span>{residenceLine}</span>
                            </span>
                            <span className="font-mono-num font-bold text-[#071A3E] dark:text-slate-200">
                              · {formatDistanceLabel(distanceKm)} (~{formatDurationLabel(estMinutes)})
                            </span>
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                            <span>{pubDateLabel}</span>
                            <span>·</span>
                            <span className="font-mono-num font-bold text-[#071A3E] dark:text-slate-200">
                              {hasDirectPhone ? `WhatsApp: ${waDisplay}` : waDisplay}
                            </span>
                          </div>
                          {levelNote && (
                            <p className="text-[11px] font-bold text-[#00C2A8] mt-0.5">{levelNote}</p>
                          )}
                        </div>
                      </div>

                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-3 line-clamp-2 leading-relaxed">
                        {translateDynamicContent(expert.avis || expert.description || '', lang)}
                      </p>

                      <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
                        {Number(expert.priceCdf) > 0 ? (
                          <MultiPrice amountCdf={Number(expert.priceCdf)} size="sm" />
                        ) : (
                          <span className="font-mono-num font-bold text-[#071A3E] dark:text-white">
                            {expert.priceLabel
                              ? translateDynamicContent(expert.priceLabel, lang)
                              : tx(lang, 'Sur devis', 'Na devis', 'On quote', 'Kwa makadirio')}
                          </span>
                        )}
                        {isVerifiedL2 ? (
                          <span className="inline-flex items-center gap-1 text-[#071A3E] dark:text-emerald-300 font-extrabold shrink-0">
                            <BadgeCheck className="w-4 h-4 text-[#00C2A8]" />
                            {t.verifiedBadgeLabel}
                          </span>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                            {tx(lang, 'Profil actif', 'Profil actif', 'Active profile', 'Wasifu hai')}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="space-y-2">
                      {hasDirectPhone && waContactUrl ? (
                        <a
                          href={waContactUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm"
                        >
                          <MessageCircle className="w-4 h-4" />
                          {tx(lang, 'Contacter', 'Benga na WhatsApp', 'Contact', 'Wasiliana')} · {waDisplay}
                        </a>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onSelectExpert(expert)}
                          className="w-full min-h-[44px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm"
                        >
                          <MessageCircle className="w-4 h-4" />
                          {tx(lang, 'Contacter via la plateforme', 'Solola na NAYOPRO', 'Contact via platform', 'Wasiliana kupitia NAYOPRO')}
                        </button>
                      )}

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleCardViewOnMap(expert)}
                          className="min-h-[38px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#00C2A8] text-[#071A3E] dark:text-white text-[11px] font-bold flex items-center justify-center gap-1"
                        >
                          <MapIcon className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {tx(lang, 'Carte', 'Carte', 'Map', 'Ramani')}
                        </button>
                        <button
                          type="button"
                          onClick={() => onSelectExpert(expert)}
                          className="min-h-[38px] rounded-xl bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold flex items-center justify-center gap-1 hover:bg-[#00d4b7]"
                        >
                          {tx(lang, 'Devis', 'Devis', 'Quote', 'Nukuu')}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            toggleFollowId(expert.id);
                            setFollowedIds(getFollowedIds());
                          }}
                          className={`min-h-[38px] rounded-xl border text-[11px] font-extrabold flex items-center justify-center gap-1 transition-colors ${
                            followedIds.includes(expert.id)
                              ? 'bg-pink-50 dark:bg-pink-950/40 border-pink-300 dark:border-pink-700 text-pink-700 dark:text-pink-300'
                              : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-pink-400'
                          }`}
                        >
                          <Heart
                            className={`w-3.5 h-3.5 ${
                              followedIds.includes(expert.id) ? 'fill-pink-500 text-pink-500' : 'text-pink-500'
                            }`}
                          />
                          {followedIds.includes(expert.id) ? tx(lang, 'Suivi ✓', 'Olandaki ✓', 'Following ✓', 'Unamfuata ✓') : tx(lang, 'Suivre', 'Landa', 'Follow', 'Fuata')}
                        </button>
                        {isBusy ? (
                          <button
                            type="button"
                            disabled
                            className="min-h-[38px] rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-extrabold flex items-center justify-center gap-1 cursor-not-allowed"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                            {t.busyBadgeLabel}
                          </button>
                        ) : hasDirectPhone ? (
                          <a
                            href={getContactGoUrl('provider', expert.id, 'tel', undefined, 'experts-list')}
                            className="min-h-[38px] rounded-xl bg-[#071A3E] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 hover:bg-[#0A2A5E]"
                          >
                            <Phone className="w-3.5 h-3.5 text-[#FFC107]" />
                            {t.callNormalBtn}
                          </a>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectExpert(expert)}
                            className="min-h-[38px] rounded-xl bg-[#071A3E] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 hover:bg-[#0A2A5E]"
                          >
                            <MessageCircle className="w-3.5 h-3.5 text-[#FFC107]" />
                            {tx(lang, 'Profil', 'Profil', 'Profile', 'Wasifu')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {hasMoreExperts && onLoadMoreExperts && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={onLoadMoreExperts}
                className="px-6 py-3 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold hover:bg-[#0A2A5E] shadow-sm"
              >
                {tx(lang, 'Charger 20 experts suivants', 'Lakisa experts 20 mosusu', 'Load next 20 experts', 'Pakia wataalamu 20 wanaofuata')}
              </button>
            </div>
          )}

          {/* BOUTON VOIR LA CARTE APRÈS LES EXPERTS */}
          <div className="pt-4 flex justify-center">
            <button
              type="button"
              onClick={() => {
                setViewMode('map');
                mapWrapperRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-black text-sm shadow-md"
            >
              <MapIcon className="w-4 h-4 text-[#00C2A8]" />
              <span>Voir la carte NAYOPRO</span>
            </button>
          </div>

          {/* CARTE NAYOPRO INTERACTIVE (PLACÉE APRÈS LES EXPERTS) */}
          {viewMode !== 'list' && (
            <div ref={mapWrapperRef} className="pt-4">
              <ExpertsInteractiveMap
                experts={smartRanked.items.map((f) => f.expert)}
                userGps={userGps}
                referenceProvince={referenceProvince}
                referenceCommune={referenceCommune}
                gpsStatus={gpsStatus}
                onRequestGps={onRequestGps}
                onChangeReferenceProvince={onChangeReferenceProvince}
                onChangeReferenceCommune={onChangeReferenceCommune}
                externalFocusExpertId={localFocusId}
                externalRouteExpertId={localRouteId}
                externalActionNonce={localActionNonce}
                onSelectExpert={onSelectExpert}
                title={t.mapTitle}
                subtitle={tx(
                  lang,
                  'Point Bleu : votre position · Points Verts : experts DISPO. Cliquez pour voir la fiche ou tracer l’itinéraire.',
                  'Point ya Bleu : esika ozali · Points ya Vert : bato ya musala DISPO. Finika pona komona to kokende.',
                  'Blue Dot: your location · Green Dots: AVAILABLE experts. Click to view profile or draw route.',
                  'Nukta ya Bluu: ulipo · Nukta za Kijani: wataalamu WALIOPO. Bonyeza kuona wasifu au kuchora njia.'
                )}
                heightClass="h-[380px] sm:h-[440px]"
              />
            </div>
          )}

          {/* JAMAIS DE PAGE VIDE : "LAISSER MA DEMANDE À NAYOPRO" */}
          <form
            onSubmit={handleLeaveDemand}
            className="bg-white rounded-3xl border border-[#00C2A8]/50 p-5 sm:p-6 space-y-4"
          >
            <div>
              <p className="text-xs font-extrabold text-[#00C2A8] uppercase">
                {smartRanked.items.length === 0
                  ? tx(
                      lang,
                      'Aucun résultat direct — Service Urgence & Recherche Assistée',
                      'Eyano ezali te sikoyo — Lisungi ya mbangu',
                      'No direct match — Emergency & Assisted Search',
                      'Hakuna matokeo ya moja kwa moja — Dharura & Utafutaji wa Msaada'
                    )
                  : tx(
                      lang,
                      'Besoin spécifique ou urgent ?',
                      'Posa ya sikisiki to ya mbangu ?',
                      'Specific or urgent need?',
                      'Hitaji maalum au la haraka?'
                    )}
              </p>
              <h3 className="font-display font-extrabold text-lg text-[#071A3E]">
                {tx(lang, 'Laisser ma demande à NAYOPRO', 'Tika lisengi na ngai na NAYOPRO', 'Send my request to NAYOPRO', 'Acha ombi langu kwa NAYOPRO')}
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                {tx(
                  lang,
                  'Nous prévenons instantanément les experts DISPO les plus proches et l’équipe NAYOPRO vous trouve une solution.',
                  'Tokoyebisa mbala moko bato ya musala pembeni mpe ekipi NAYOPRO ekosalisa yo.',
                  'We immediately notify the closest AVAILABLE experts and the NAYOPRO team finds your solution.',
                  'Tunawajulisha mara moja wataalamu waliopo karibu na timu ya NAYOPRO inakutafutia suluhisho.'
                )}
              </p>
            </div>

            {demandSentMsg && (
              <div className="p-3 rounded-xl bg-[#00C2A8]/15 text-xs font-bold text-[#071A3E] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0" />
                <span>{demandSentMsg}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                value={demandNeed}
                onChange={(e) => setDemandNeed(e.target.value)}
                placeholder={tx(
                  lang,
                  'Décrivez votre besoin (ex: Plombier urgent fuite eau)...',
                  'Limbola posa na yo (ndakisa: Plombier ya mbangu mayi etangi)...',
                  'Describe your need (e.g. Urgent plumber for water leak)...',
                  'Eleza hitaji lako (mfano: Fundi bomba wa dharura)...'
                )}
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <input
                type="tel"
                value={demandPhone}
                onChange={(e) => setDemandPhone(e.target.value)}
                placeholder={t.problemWhatsappLabel}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={demandUrgent}
                  onChange={(e) => setDemandUrgent(e.target.checked)}
                  className="accent-[#00C2A8]"
                />
                {tx(
                  lang,
                  'Demande urgente (alerter les experts DISPO à proximité maintenant)',
                  'Lisengi ya mbangu (yebisa bato ya musala pembeni sikoyo)',
                  'Urgent request (alert nearby AVAILABLE experts now)',
                  'Ombi la dharura (julisha wataalamu waliopo karibu sasa)'
                )}
              </label>

              <button
                type="submit"
                disabled={demandSending}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold hover:bg-[#0A2A5E]"
              >
                <Send className="w-3.5 h-3.5 text-[#00C2A8]" />
                {demandSending
                  ? tx(lang, 'Envoi...', 'Ezali kotindama...', 'Sending...', 'Inatuma...')
                  : tx(lang, 'Laisser ma demande à NAYOPRO', 'Tika lisengi na ngai na NAYOPRO', 'Send my request to NAYOPRO', 'Acha ombi langu kwa NAYOPRO')}
              </button>
            </div>
          </form>
        </>
      )}

      {/* Modal direct "Devenir Expert" -> collection Firestore 'experts' */}
      {showExpertModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 pt-safe sm:p-4 sm:pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-3xl border border-slate-200 dark:border-slate-800 max-w-lg w-full p-5 pb-safe sm:p-6 space-y-4 my-auto max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain shadow-2xl">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Wrench className="w-5 h-5 text-[#00C2A8]" />
                <h2 className="font-display font-extrabold text-lg text-[#071A3E] dark:text-white">
                  {tx(lang, 'Devenir Expert sur NAYOPRO', 'Kokoma Expert na NAYOPRO', 'Become an Expert on NAYOPRO', 'Kuwa Mtaalamu kwenye NAYOPRO')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowExpertModal(false)}
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {expError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                {expError}
              </div>
            )}

            <form onSubmit={handleCreateExpertSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Votre nom complet *
                </label>
                <input
                  type="text"
                  required
                  value={expNom}
                  onChange={(e) => setExpNom(e.target.value)}
                  placeholder="Ex: Patrick Mukendi"
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Domaine / Métier *
                </label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {['Plombier', 'Électricien', 'Coiffeur', 'Informaticien', 'Maçon', 'Mécanicien', 'Peintre', 'Menuisier'].map(
                    (trade) => (
                      <button
                        key={trade}
                        type="button"
                        onClick={() => setExpDomaine(trade)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                          expDomaine.toLowerCase() === trade.toLowerCase()
                            ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {trade}
                      </button>
                    )
                  )}
                </div>
                <input
                  type="text"
                  required
                  value={expDomaine}
                  onChange={(e) => setExpDomaine(e.target.value)}
                  placeholder="Ex: Plombier, Électricien, Coiffeur, Informaticien..."
                  className="mt-2 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Tarif / Prix indicatif (CDF)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={expPrix}
                    onChange={(e) => setExpPrix(e.target.value)}
                    placeholder="Ex: 25000"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    Numéro WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    value={expWhatsapp}
                    onChange={(e) => setExpWhatsapp(e.target.value)}
                    placeholder="Ex: +243 812 345 678"
                    className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Ville / Commune
                </label>
                <input
                  type="text"
                  value={expVille}
                  onChange={(e) => setExpVille(e.target.value)}
                  placeholder="Ex: Kinshasa · Limete"
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Avis / Spécialité & Expérience
                </label>
                <textarea
                  rows={2}
                  value={expAvis}
                  onChange={(e) => setExpAvis(e.target.value)}
                  placeholder="Ex: 5/5 · Dépannage rapide 24h/24, installation sanitaire et tuyauterie."
                  className="mt-1 w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                  Photo de profil
                </label>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Prendre une photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="user"
                      onChange={handleExpPhotoChange}
                      className="sr-only"
                    />
                  </label>
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-bold text-[#071A3E] dark:text-white cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Galerie</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleExpPhotoChange}
                      className="sr-only"
                    />
                  </label>
                  {expPhotoUrl && (
                    <img
                      src={expPhotoUrl}
                      alt="Aperçu expert"
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200"
                    />
                  )}
                </div>
              </div>

              <button
                type="submit"
                disabled={expSaving}
                className="w-full py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold text-sm hover:bg-[#00d4b7] disabled:opacity-60"
              >
                {expSaving ? 'Publication en cours...' : 'Publier mon profil Expert en direct'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowExpertModal(false);
                  onBecomeExpert();
                }}
                className="w-full py-2 text-xs font-bold text-slate-500 hover:text-[#071A3E] underline"
              >
                Ou activer un abonnement VIP NAYO-EX (Matricule)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
