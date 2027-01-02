import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Plus,
  Search,
  Send,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Upload,
  Video,
  Wallet,
  X,
} from 'lucide-react';
import { api, buildWhatsAppLink, getContactGoUrl, isClientPreviewUser } from '../lib/api.ts';
import {
  sanitizePayerPhoneForPrefill,
  validatePayerIdentity,
} from '../../shared/paymentValidation.ts';
import {
  publishProductDirectOnline,
  saveDemandeOnline,
  uploadUserMediaToStorage,
} from '../lib/firestoreSync.ts';
import { buildCardWhatsappUrl, formatPubDate, formatWhatsappDisplay, hasCardPhone } from '../lib/cardFormat.ts';
import { MultiPrice, useCurrency } from '../lib/currency.tsx';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { formatTranslation, translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import {
  MAX_VIDEO_DURATION_SECONDS,
  MEDIA_UPLOAD_LIMIT_BANNER,
  PHOTO_ONLY_INPUT_ACCEPT,
  validatePhotoFile,
  validateVideoFile,
} from '../lib/mediaUpload.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import {
  FOLLOW_UPDATED_EVENT,
  isFollowingId,
  toggleFollowId,
  validateMobileMoneyCapture,
} from '../lib/captureValidation.ts';
import {
  getKycSubmissions,
  getPaymentCaptures,
  getVendorDebts,
  savePaymentCaptures,
  saveVendorDebts,
  type KycSubmission,
} from '../lib/adminLiveBridge.ts';
import type { MachineryItem, MaterialItem, PaymentOperator, UserAccount } from '../types.ts';
import { MaterialVisual } from './BrandVisuals.tsx';
import { DrcLocationFields } from './DrcLocationFields.tsx';
import { PaymentMethodsPanel } from './PaymentMethodsPanel.tsx';
import { SubscriptionStatusWidget } from './SubscriptionStatusWidget.tsx';
import { GlobalCommerceHub } from './GlobalCommerceHub.tsx';
import type { SubscriptionPlanId } from '../lib/subscriptionSystem.ts';

export type MarketTabFilter = 'Tout' | 'Matériaux' | 'Location Grue' | 'Boutique';

interface MarketViewProps {
  materials: MaterialItem[];
  machineryFleet?: MachineryItem[];
  currentUser?: UserAccount | null;
  initialQuery?: string;
  initialCatTab?: MarketTabFilter;
  initialReserveItem?: MaterialItem | null;
  hasMoreMaterials?: boolean;
  onLoadMoreMaterials?: () => void;
  onClearInitialReserve?: () => void;
  onOrderMaterial: (material: MaterialItem) => void;
  onContactSeller?: (material: MaterialItem) => void;
  onRequestSellerQuote?: (material: MaterialItem) => void;
  onBecomeSeller: () => void;
  onMachineryBooked?: () => void;
  onOpenSubscription?: (planId?: SubscriptionPlanId) => void;
  onOpenExperts?: () => void;
}

interface MarketCategoryDef {
  id: string;
  label: string;
  subItems: string[];
}

const MARKET_CATEGORIES_12: MarketCategoryDef[] = [
  { id: 'cat-01', label: '01. Construction & Gros Œuvre', subItems: ['Ciment', 'Sable', 'Gravier', 'Fer à béton', 'Briques', 'Caillasse', 'AUTRE'] },
  { id: 'cat-02', label: '02. Peinture, Carrelage & Finition', subItems: ['Peinture', 'Carrelage', 'Plâtre', 'Vernis', 'Colles', 'AUTRE'] },
  { id: 'cat-03', label: '03. Bois, Menuiserie & Toiture', subItems: ['Bois rouge', 'Tôles', 'Charpente', 'Contreplaqué', 'AUTRE'] },
  { id: 'cat-04', label: '04. Plomberie & Sanitaire', subItems: ['Tuyaux', 'Robinets', 'WC', 'Citerne', 'Surpresseur', 'AUTRE'] },
  { id: 'cat-05', label: '05. Électricité & Solaire', subItems: ['Solaire', 'Batterie', 'Onduleur', 'Câble', 'Ampoule', 'AUTRE'] },
  { id: 'cat-06', label: '06. Outillage & Quincaillerie', subItems: ['Perceuse', 'Meuleuse', 'Serrure', 'Quincaillerie', 'AUTRE'] },
  { id: 'cat-07', label: '07. Location Engins & Matériel', subItems: ['Grue', 'Camion benne', 'Bétonnière', 'Groupe électrogène', 'AUTRE'] },
  { id: 'cat-08', label: '08. Informatique & Électronique', subItems: ['Téléphone', 'PC', 'Imprimante', 'Caméra', 'AUTRE'] },
  { id: 'cat-09', label: '09. Maison, Meubles & Électroménager', subItems: ['Salon', 'Frigo', 'Climatiseur', 'TV', 'Cuisinière', 'AUTRE'] },
  { id: 'cat-10', label: '10. Automobile, Moto & Pièces', subItems: ['Pneus', 'Batterie auto', 'Huile moteur', 'Moto', 'AUTRE'] },
  { id: 'cat-11', label: '11. Mode, Beauté & Vivres', subItems: ['Wax', 'Chaussures', 'Cosmétique', 'Alimentation', 'AUTRE'] },
  { id: 'cat-12', label: '12. Industrie, Agriculture & Pro', subItems: ['Machines', 'Semences', 'Engrais', 'EPI Chantier', 'AUTRE'] },
];

export const MarketView: React.FC<MarketViewProps> = ({
  materials,
  machineryFleet = [],
  currentUser,
  initialQuery = '',
  initialCatTab = 'Tout',
  initialReserveItem = null,
  hasMoreMaterials = false,
  onLoadMoreMaterials,
  onClearInitialReserve,
  onOrderMaterial,
  onContactSeller,
  onRequestSellerQuote,
  onBecomeSeller,
  onMachineryBooked,
  onOpenSubscription,
  onOpenExperts,
}) => {
  const { lang, t, tr, lightMode } = useLanguage();
  const [activeCatTab, setActiveCatTab] = useState<MarketTabFilter>(initialCatTab);
  const [keyword, setKeyword] = useState(initialQuery);
  const [marketMainTab, setMarketMainTab] = useState<'acheter' | 'vendre'>('acheter');

  // Publication directe "Vendre un produit" (collection 'produits_marche')
  const [showSellModal, setShowSellModal] = useState(false);
  const [sellNom, setSellNom] = useState('');
  const [sellPrix, setSellPrix] = useState('');
  const [sellDescription, setSellDescription] = useState('');
  const [sellVendeur, setSellVendeur] = useState(currentUser?.name || '');
  const [sellWhatsapp, setSellWhatsapp] = useState(currentUser?.phone || '');
  const [sellVille, setSellVille] = useState(currentUser?.commune || currentUser?.province || 'Kinshasa');
  const [sellPhotoUrl, setSellPhotoUrl] = useState('');
  const [sellVideoUrl, setSellVideoUrl] = useState('');
  const [sellMediaUploading, setSellMediaUploading] = useState(false);
  const [sellMediaProgress, setSellMediaProgress] = useState(0);
  const [sellMediaStatus, setSellMediaStatus] = useState('');
  const [sellSaving, setSellSaving] = useState(false);
  const [sellError, setSellError] = useState<string | null>(null);
  const [sellSuccess, setSellSuccess] = useState<string | null>(null);
  const [failedProductPhotos, setFailedProductPhotos] = useState<Record<string, true>>({});

  React.useEffect(() => {
    setActiveCatTab(initialCatTab);
  }, [initialCatTab]);

  React.useEffect(() => {
    setKeyword(initialQuery);
  }, [initialQuery]);
  const [filterProvince, setFilterProvince] = useState('all');
  const [commune, setCommune] = useState('all');
  const [demandNeed, setDemandNeed] = useState('');
  const [demandPhone, setDemandPhone] = useState(currentUser?.phone || '');
  const [demandSent, setDemandSent] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { formatTriple, formatPrimary, rates } = useCurrency();

  // Panier / Réservation Produit + Paiement NAYO PRO (Capture + Wallet Vendeur + 20%)
  const [reserveItem, setReserveItem] = useState<MaterialItem | null>(initialReserveItem);
  const [reserveQty, setReserveQty] = useState(1);
  const [reserveCommune, setReserveCommune] = useState(currentUser?.commune || 'Gombe');
  const [reservePhone, setReservePhone] = useState(() =>
    sanitizePayerPhoneForPrefill(currentUser?.phone)
  );
  const [reserveOperator, setReserveOperator] = useState<PaymentOperator>('M-Pesa');
  const [reserveBusy, setReserveBusy] = useState(false);
  const [reserveSuccess, setReserveSuccess] = useState<string | null>(null);
  const [reserveError, setReserveError] = useState<string | null>(null);
  const [reservePayByNayo, setReservePayByNayo] = useState(false);
  const [reserveTxRef, setReserveTxRef] = useState('');
  const [reservePayDate, setReservePayDate] = useState(() => new Date().toISOString().slice(0, 16));
  const [reserveCaptureUrl, setReserveCaptureUrl] = useState('');

  // 12 Catégories Marché + noeud AUTRE
  const [selectedMarketCatId, setSelectedMarketCatId] = useState<string>('ALL');
  const [activeAutreCatLabel, setActiveAutreCatLabel] = useState<string | null>(null);
  const [autreCustomText, setAutreCustomText] = useState('');
  const [, setFollowTick] = useState(0);

  useEffect(() => {
    const onFollowChange = () => setFollowTick((t) => t + 1);
    window.addEventListener(FOLLOW_UPDATED_EVENT, onFollowChange);
    return () => window.removeEventListener(FOLLOW_UPDATED_EVENT, onFollowChange);
  }, []);

  React.useEffect(() => {
    if (initialReserveItem) {
      setReserveItem(initialReserveItem);
      setReserveQty(1);
      setReserveSuccess(null);
      setReserveError(null);
      setReservePayByNayo(false);
      setReserveTxRef('');
      setReserveCaptureUrl('');
    }
  }, [initialReserveItem]);

  // Location Engins BTP
  const [bookingMachine, setBookingMachine] = useState<MachineryItem | null>(null);
  const [rentStartDate, setRentStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rentEndDate, setRentEndDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [rentClientName, setRentClientName] = useState(currentUser?.name || '');
  const [rentClientPhone, setRentClientPhone] = useState(currentUser?.phone || '');
  const [rentCommune, setRentCommune] = useState(currentUser?.commune || 'Gombe');
  const [rentPaymentOperator, setRentPaymentOperator] = useState<PaymentOperator>('M-Pesa');
  const [rentNotes, setRentNotes] = useState('');
  const [rentBusy, setRentBusy] = useState(false);
  const [rentError, setRentError] = useState<string | null>(null);
  const [rentSuccess, setRentSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  const resolveMarketBucket = (m: MaterialItem): Exclude<MarketTabFilter, 'Tout'> => {
    if (m.marketCategory) return m.marketCategory;
    if (m.isRental || /grue|location|engin/i.test(`${m.name} ${m.category}`)) return 'Location Grue';
    if (/perceuse|outil|boutique|peinture/i.test(`${m.name} ${m.category}`)) return 'Boutique';
    return 'Matériaux';
  };

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const sampleMaterials: MaterialItem[] = [
      {
        id: 'samp-1',
        sellerId: 'sel-1',
        name: tr.market_samp_cement_name,
        category: tr.market_samp_cement_cat,
        unit: tr.market_samp_cement_unit,
        priceCdf: 28500,
        supplier: 'Quincaillerie Kinshasa',
        sellerPhone: '',
        commune: 'Limete',
        visualKey: 'ciment',
        description: tr.market_samp_cement_desc,
        inStock: true,
      },
      {
        id: 'samp-2',
        sellerId: 'sel-2',
        name: tr.market_samp_sand_name,
        category: tr.market_samp_sand_cat,
        unit: tr.market_samp_sand_unit,
        priceCdf: 125000,
        supplier: 'Congo Sable Pro',
        sellerPhone: '',
        commune: 'Ngaliema',
        visualKey: 'sable',
        description: tr.market_samp_sand_desc,
        inStock: true,
      },
      {
        id: 'samp-3',
        sellerId: 'sel-3',
        name: tr.market_samp_iron_name,
        category: tr.market_samp_iron_cat,
        unit: tr.market_samp_iron_unit,
        priceCdf: 18000,
        supplier: 'Kinshasa Fer & Acier',
        sellerPhone: '',
        commune: 'Gombe',
        visualKey: 'fer',
        description: tr.market_samp_iron_desc,
        inStock: true,
      },
      {
        id: 'samp-4',
        sellerId: 'sel-4',
        name: tr.market_samp_paint_name,
        category: tr.market_samp_paint_cat,
        unit: tr.market_samp_paint_unit,
        priceCdf: 65000,
        supplier: 'Deco Kin Peintures',
        sellerPhone: '',
        commune: 'Bandalungwa',
        visualKey: 'peinture',
        description: tr.market_samp_paint_desc,
        inStock: true,
      },
    ];
    const activeMarketCat =
      selectedMarketCatId !== 'ALL'
        ? MARKET_CATEGORIES_12.find((c) => c.id === selectedMarketCatId) || null
        : null;
    const list = materials.length > 0 ? materials : sampleMaterials;
    return list.filter((m) => {
      if (m.inStock !== true || m.visible === false) return false;
      const st = String(m.statut || m.status || '').trim().toLowerCase();
      if (st && st !== 'approuve' && st !== 'approuvee') return false;
      if (activeCatTab !== 'Tout' && resolveMarketBucket(m) !== activeCatTab) return false;
      if (activeMarketCat) {
        const hayCat = `${m.name} ${m.category} ${m.description} ${m.supplier}`.toLowerCase();
        const catKeywords = [
          ...activeMarketCat.subItems.filter((s) => s !== 'AUTRE'),
          ...activeMarketCat.label
            .replace(/^\d+\.\s*/, '')
            .split(/[\s,&]+/)
            .filter((w) => w.length >= 4),
        ].map((kw) => kw.toLowerCase());
        const matchesCat = catKeywords.some((kw) => hayCat.includes(kw));
        if (!matchesCat) return false;
      }
      if (filterProvince !== 'all' && (m.province || 'Kinshasa') !== filterProvince) return false;
      if (commune !== 'all' && (m.stockCommune || m.commune) !== commune && m.commune !== commune) return false;
      if (q) {
        const hay = `${m.name} ${m.category} ${m.supplier} ${m.province || ''} ${m.commune} ${m.stockCommune || ''} ${m.stockQuantityLabel || ''} ${m.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [materials, activeCatTab, selectedMarketCatId, keyword, filterProvince, commune, tr]);

  const handleConfirmReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveItem) return;
    setReserveError(null);
    const errs: Record<string, string> = {};
    if (!reserveQty || reserveQty < 1) {
      errs['reserve-qty'] = tx(lang, 'Quantité minimale : 1.', 'Motango ya nse : 1.', 'Minimum quantity: 1.', 'Kiasi cha chini: 1.');
    }
    if (!reserveCommune.trim()) {
      errs['reserve-commune'] = tx(lang, 'Indiquez la commune de livraison.', 'Koma commune ya komema.', 'Enter delivery commune.', 'Weka wilaya ya kupeleka.');
    }
    if (!reservePhone.trim()) {
      errs['reserve-phone'] = tx(lang, 'Indiquez votre numéro WhatsApp.', 'Koma nimero na yo ya WhatsApp.', 'Enter your WhatsApp number.', 'Weka nambari yako ya WhatsApp.');
    } else if (reservePayByNayo) {
      const payCheck = validatePayerIdentity({
        phone: reservePhone,
        requireName: false,
      });
      if (!payCheck.ok) {
        errs['reserve-phone'] = payCheck.phoneError || payCheck.message || 'Numéro Mobile Money invalide.';
      }
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstId = Object.keys(errs)[0];
      setReserveError(errs[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, 'reserve-qty': '', 'reserve-commune': '', 'reserve-phone': '' }));

    const unitCdf = reserveItem.isRental && reserveItem.pricePerDayCdf ? reserveItem.pricePerDayCdf : reserveItem.priceCdf;
    const totalCdf = unitCdf * reserveQty;

    // Vérification du Wallet vendeur et validation stricte de la capture si paiement par NAYO PRO
    const sellerNormPhone = (reserveItem.sellerPhone || '').replace(/\D/g, '');
    let matchedWalletRecord: { activated: boolean; walletNumber: string; matricule?: string; vendorName?: string } | undefined;
    try {
      const rawWallets = localStorage.getItem('nayopro_vendor_wallets');
      const walletMap = rawWallets ? (JSON.parse(rawWallets) as Record<string, { activated: boolean; walletNumber: string; matricule?: string; vendorName?: string }>) : {};
      matchedWalletRecord = Object.values(walletMap).find(
        (w) =>
          w?.activated &&
          ((sellerNormPhone && (w.walletNumber || '').replace(/\D/g, '').includes(sellerNormPhone.slice(-8))) ||
            (w.vendorName || '').toLowerCase() === (reserveItem.supplier || '').toLowerCase())
      );
    } catch {
      // ignore storage read error
    }
    const kycSubs = getKycSubmissions();
    const matchedKyc: KycSubmission | undefined = kycSubs.find(
      (k) =>
        (k.status === 'VALIDE' || k.isWalletActivated) &&
        ((sellerNormPhone && k.phone.replace(/\D/g, '').includes(sellerNormPhone.slice(-8))) ||
          k.fullName.toLowerCase() === (reserveItem.supplier || '').toLowerCase())
    );
    const sellerWalletActive = Boolean(matchedWalletRecord || matchedKyc || reserveItem.sellerId?.startsWith('sel-'));

    const isClientPreview = isClientPreviewUser(currentUser);
    if (reservePayByNayo && !isClientPreview) {
      if (!sellerWalletActive) {
        setReserveError(
          'Paiement par NAYO PRO bloqué : le vendeur n’a pas encore activé son Wallet officiel auprès de l’Admin.'
        );
        return;
      }
      const check = validateMobileMoneyCapture({
        screenshotUrl: reserveCaptureUrl,
        transactionRef: reserveTxRef,
        paymentDate: reservePayDate,
        amount: totalCdf,
      });
      if (!check.valid) {
        setReserveError(check.reason || 'Capture Mobile Money invalide ou refusée.');
        return;
      }
    }

    await runLocked('market-reserve', async () => {
      setReserveBusy(true);
      try {
        const deliveryProvince = filterProvince !== 'all' ? filterProvince : currentUser?.province || reserveItem.province || 'Kinshasa';
        const deliveryCommune = reserveCommune.trim() || reserveItem.commune;
        const orderRes = await api.createMaterialOrder({
          materialId: reserveItem.id,
          quantity: reserveQty,
          province: deliveryProvince,
          commune: deliveryCommune,
          clientName: currentUser?.name || undefined,
          clientPhone: reservePhone.trim() || currentUser?.phone || undefined,
        });

        // Sécurité Règle 17 : en Mode Client (aperçu Admin), aucune écriture Firestore ni localStorage réel !
        if (!isClientPreview) {
          void saveDemandeOnline({
            id: orderRes.order.id,
            requestType: 'MATERIAUX',
            clientName: orderRes.order.clientName || currentUser?.name || 'Client NAYOPRO',
            clientPhone: reservePhone.trim() || currentUser?.phone || undefined,
            providerName: reserveItem.supplier,
            serviceLabel: `${reserveItem.name} (x${reserveQty})`,
            commune: deliveryCommune,
            estimatedPriceCdf: totalCdf,
            details: `Commande ${orderRes.order.orderNumber} · ${reserveQty} × ${reserveItem.name} via ${reserveOperator}`,
          }).catch(() => {});

          if (reservePayByNayo) {
            const officialWalletPhone =
              matchedWalletRecord?.walletNumber ||
              matchedKyc?.activatedWalletNumber ||
              matchedKyc?.phone ||
              reserveItem.sellerPhone ||
              'Plateforme NAYO PRO';
            const mobileOperator: 'M-Pesa' | 'Orange Money' | 'Airtel Money' =
              reserveOperator === 'Orange Money' || reserveOperator === 'Airtel Money'
                ? reserveOperator
                : 'M-Pesa';
            const capEntry = {
              id: `pay-cap-ord-${Date.now()}`,
              submittedAt: new Date().toISOString(),
              payerName: currentUser?.name || 'Client NAYOPRO',
              payerPhone: reservePhone.trim() || currentUser?.phone || '+243',
              beneficiaryName: reserveItem.supplier,
              beneficiaryPhone: officialWalletPhone,
              targetType: 'COMMANDE_MARCHE' as const,
              targetRef: `${orderRes.order.orderNumber || orderRes.order.id} · ${reserveItem.name}`,
              amount: totalCdf,
              currency: 'CDF' as const,
              operator: mobileOperator,
              transactionRef: reserveTxRef.trim().toUpperCase(),
              screenshotUrl: reserveCaptureUrl,
              status: 'EN_ATTENTE' as const,
            };
            savePaymentCaptures([capEntry, ...getPaymentCaptures()]);

            const existingDebts = getVendorDebts();
            const commissionCdf = Math.round(totalCdf * 0.2);
            saveVendorDebts([
              {
                id: `debt-${Date.now()}`,
                vendorId: reserveItem.sellerId || 'vendor',
                vendorName: reserveItem.supplier,
                vendorMatricule: matchedWalletRecord?.matricule || matchedKyc?.matricule || 'NAYO-VD-PRO',
                vendorPhone: officialWalletPhone,
                orderNumber: orderRes.order.orderNumber || `CMD-${Date.now()}`,
                saleAmountUsd: Number((totalCdf / (rates.usdToCdf || 2300)).toFixed(2)),
                debtUsd: Number((commissionCdf / (rates.usdToCdf || 2300)).toFixed(2)),
                createdAt: new Date().toISOString(),
                hoursElapsed: 0,
                reminderCount: 0,
                blocked: false,
                status: 'IMPAYEE',
              },
              ...existingDebts,
            ]);
          }
        }

        setReserveSuccess(
          isClientPreview
            ? `COMMANDE TEST SIMULÉE (${orderRes.order.orderNumber || orderRes.order.id}) : ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}). Aucune commande réelle créée, aucun paiement réel débité, aucune notification envoyée au vendeur. Effacée automatiquement en quittant le mode Client.`
            : reservePayByNayo
              ? tx(
                  lang,
                  `Paiement protégé NAYO PRO enregistré (${formatPrimary(totalCdf)}) ! Preuve ${reserveTxRef.toUpperCase()} acceptée et transmise à l’Admin.`,
                  `Kofuta na NAYO PRO endimami (${formatPrimary(totalCdf)})!`,
                  `Protected NAYO PRO payment submitted (${formatPrimary(totalCdf)})! Proof accepted.`,
                  `Malipo yaliyolindwa na NAYO PRO yametumwa (${formatPrimary(totalCdf)})!`
                )
              : tx(
                  lang,
                  `Réservation confirmée : ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) via ${reserveOperator}. Le vendeur ${reserveItem.supplier} vous contacte rapidement.`,
                  `Kobomba endimami : ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) na ${reserveOperator}. Moteki ${reserveItem.supplier} akobenga yo noki.`,
                  `Reservation confirmed: ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) via ${reserveOperator}. Seller ${reserveItem.supplier} will contact you shortly.`,
                  `Uhifadhi umethibitishwa: ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) kupitia ${reserveOperator}. Muuzaji ${reserveItem.supplier} atawasiliana nawe hivi karibuni.`
                )
        );
      } catch (err) {
        setReserveError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur lors de la réservation.', 'Libunga na kobomba.', 'Reservation error.', 'Hitilafu ya kuhifadhi.')
        );
      } finally {
        setReserveBusy(false);
      }
    });
  };

  const handleLeaveMaterialDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemandSent(null);
    if (!demandNeed.trim()) {
      const msg = tx(lang, 'Décrivez les matériaux recherchés.', 'Koma bisaleli oyo oluki.', 'Describe the materials you need.', 'Eleza vifaa unavyohitaji.');
      setFieldErrors((prev) => ({ ...prev, 'market-demand-need': msg }));
      focusAndShakeField('market-demand-need');
      return;
    }
    setFieldErrors((prev) => ({ ...prev, 'market-demand-need': '' }));
    await runLocked('market-demand', async () => {
      setSending(true);
      try {
        const demProvince = filterProvince !== 'all' ? filterProvince : 'Kinshasa';
        const demCommune = commune !== 'all' ? commune : 'Gombe';
        const demPhone = demandPhone.trim() || currentUser?.phone;
        const demRes = await api.createDemand({
          query: demandNeed.trim() || `Matériaux : ${keyword || 'Commande chantier'}`,
          service: 'Vendeur Matériaux',
          province: demProvince,
          commune: demCommune,
          userPhone: demPhone,
          userName: currentUser?.name,
          urgent: true,
        });
        if (!isClientPreviewUser(currentUser)) {
          void saveDemandeOnline({
            id: demRes.demand.id,
            requestType: 'MATERIAUX',
            clientName: currentUser?.name || 'Client NAYOPRO',
            clientPhone: demPhone || undefined,
            serviceLabel: 'Vendeur Matériaux',
            commune: demCommune,
            details: demandNeed.trim(),
          }).catch(() => {});
        }
        setDemandSent(
          tx(
            lang,
            'Votre demande matériaux a été transmise à NAYOPRO et aux vendeurs proches !',
            'Senga na yo ya bisaleli etindami na NAYOPRO mpe na bateki ya pene!',
            'Your materials request has been sent to NAYOPRO and nearby sellers!',
            'Ombi lako la vifaa limetumwa kwa NAYOPRO na wauzaji wa karibu!'
          )
        );
        setDemandNeed('');
      } catch (err) {
        setDemandSent(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur lors de l’envoi.', 'Libunga na kotinda.', 'Sending error.', 'Hitilafu ya kutuma.')
        );
      } finally {
        setSending(false);
      }
    });
  };

  const handleConfirmMachineryBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingMachine) return;
    setRentError(null);
    const errs: Record<string, string> = {};
    if (!rentStartDate) {
      errs['rent-start-date'] = tx(lang, 'Date début requise.', 'Mokolo ya kobanda esengeli.', 'Start date required.', 'Tarehe ya kuanza inahitajika.');
    }
    if (!rentEndDate || (rentStartDate && rentEndDate < rentStartDate)) {
      errs['rent-end-date'] = tx(lang, 'Date fin invalide.', 'Mokolo ya kosila ezali malamu te.', 'Invalid end date.', 'Tarehe ya mwisho si sahihi.');
    }
    if (!rentClientName.trim()) {
      errs['rent-client-name'] = tx(lang, 'Entrez votre nom complet.', 'Koma kombo na yo mobimba.', 'Enter your full name.', 'Weka jina lako kamili.');
    }
    if (!rentClientPhone.trim()) {
      errs['rent-client-phone'] = tx(lang, 'Entrez votre numéro WhatsApp.', 'Koma nimero na yo ya WhatsApp.', 'Enter your WhatsApp number.', 'Weka nambari yako ya WhatsApp.');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstId = Object.keys(errs)[0];
      setRentError(errs[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({
      ...prev,
      'rent-start-date': '',
      'rent-end-date': '',
      'rent-client-name': '',
      'rent-client-phone': '',
    }));
    await runLocked('market-rent', async () => {
      setRentBusy(true);
      try {
        const res = await api.requestMachineryRent(bookingMachine.id, {
          startDate: rentStartDate,
          endDate: rentEndDate,
          clientName: rentClientName.trim() || currentUser?.name || 'Client NAYOPRO',
          clientPhone: rentClientPhone.trim(),
          province: filterProvince !== 'all' ? filterProvince : 'Kinshasa',
          commune: rentCommune.trim() || bookingMachine.commune,
          notes: rentNotes.trim() || undefined,
        });
        void saveDemandeOnline({
          id: res.rental.id,
          requestType: 'SERVICE',
          clientName: rentClientName.trim() || currentUser?.name || 'Client NAYOPRO',
          clientPhone: rentClientPhone.trim(),
          serviceLabel: `Location Engin : ${bookingMachine.name}`,
          commune: rentCommune.trim() || bookingMachine.commune,
          estimatedPriceCdf: res.rental.totalCdf,
          details: `${res.rental.rentalNumber} · Du ${rentStartDate} au ${rentEndDate}${rentNotes.trim() ? ` · ${rentNotes.trim()}` : ''}`,
        }).catch(() => {});
        setRentSuccess(
          tx(
            lang,
            `Réservation confirmée (${res.rental.rentalNumber}) pour ${bookingMachine.name} du ${rentStartDate} au ${rentEndDate}.`,
            `Kobomba endimami (${res.rental.rentalNumber}) mpo na ${bookingMachine.name} banda ${rentStartDate} kino ${rentEndDate}.`,
            `Booking confirmed (${res.rental.rentalNumber}) for ${bookingMachine.name} from ${rentStartDate} to ${rentEndDate}.`,
            `Uhifadhi umethibitishwa (${res.rental.rentalNumber}) kwa ${bookingMachine.name} kuanzia ${rentStartDate} hadi ${rentEndDate}.`
          )
        );
        setBookingMachine(null);
        setRentNotes('');
        onMachineryBooked?.();
      } catch (err) {
        setRentError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur réservation engin.', 'Libunga na kobomba engin.', 'Equipment booking error.', 'Hitilafu ya kuhifadhi mtambo.')
        );
      } finally {
        setRentBusy(false);
      }
    });
  };

  const handleSellPhotoUpload = async (file: File | null) => {
    if (!file) return;
    setSellError(null);
    const check = validatePhotoFile(file);
    if (!check.ok) {
      setSellError(check.error);
      return;
    }
    setSellMediaUploading(true);
    setSellMediaProgress(5);
    setSellMediaStatus(`Chargement photo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`);
    try {
      if (file.size <= 4_000_000) {
        const compressed = await compressImageFile(file, 800, 0.8);
        setSellPhotoUrl(compressed);
        setSellMediaProgress(100);
      } else {
        const url = await uploadUserMediaToStorage(file, {
          onProgress: (pct) => setSellMediaProgress(Math.max(5, Math.min(100, Math.round(pct)))),
          onStatusNotice: (msg) => setSellMediaStatus(msg),
        });
        setSellPhotoUrl(url);
        setSellMediaProgress(100);
      }
    } catch {
      try {
        const compressed = await compressImageFile(file, 800, 0.8);
        setSellPhotoUrl(compressed);
        setSellMediaProgress(100);
      } catch {
        setSellError(tx(lang, 'Impossible de lire la photo du produit.', 'Ekoki te kotanga photo.', 'Unable to read product photo.', 'Imeshindwa kusoma picha.'));
      }
    } finally {
      setSellMediaUploading(false);
    }
  };

  const handleSellVideoUpload = async (file: File | null) => {
    if (!file) return;
    setSellError(null);
    const dur = await new Promise<number>((resolve) => {
      const u = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'metadata';
      const done = (d: number) => {
        try { URL.revokeObjectURL(u); } catch {}
        resolve(Number.isFinite(d) ? d : 0);
      };
      const tId = window.setTimeout(() => done(0), 5000);
      v.onloadedmetadata = () => { window.clearTimeout(tId); done(v.duration || 0); };
      v.onerror = () => { window.clearTimeout(tId); done(0); };
      v.src = u;
    });
    const check = validateVideoFile(file, dur > 0 ? dur : undefined);
    if (!check.ok) {
      setSellError(check.error);
      return;
    }
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      setSellError('Vidéo trop longue (max 5 minutes / 500 Mo).');
      return;
    }
    setSellMediaUploading(true);
    setSellMediaProgress(2);
    setSellMediaStatus(`Compression auto & envoi vidéo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`);
    try {
      const url = await uploadUserMediaToStorage(file, {
        onProgress: (pct) => setSellMediaProgress(Math.max(2, Math.min(100, Math.round(pct)))),
        onStatusNotice: (msg) => setSellMediaStatus(msg),
      });
      setSellVideoUrl(url);
      setSellMediaProgress(100);
    } catch (err) {
      setSellError(err instanceof Error ? err.message : "Échec de l'envoi vidéo.");
    } finally {
      setSellMediaUploading(false);
    }
  };

  const handleDirectSellSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSellError(null);
    const priceNum = Number(String(sellPrix).replace(/[^\d.]/g, ''));
    if (!sellNom.trim() || !sellVendeur.trim() || !sellWhatsapp.trim() || !Number.isFinite(priceNum) || priceNum <= 0) {
      setSellError(
        tx(
          lang,
          'Remplissez le nom du produit, le prix (CDF), votre nom de vendeur et votre WhatsApp.',
          'Koma kombo ya eloko, ntalo (CDF), kombo ya moteki mpe WhatsApp.',
          'Fill in product name, price (CDF), seller name and WhatsApp.',
          'Jaza jina la bidhaa, bei (CDF), jina la muuzaji na WhatsApp.'
        )
      );
      return;
    }
    setSellSaving(true);
    try {
      await publishProductDirectOnline({
        nom: sellNom.trim(),
        prixCdf: priceNum,
        description: sellDescription.trim() || `${sellNom.trim()} disponible chez ${sellVendeur.trim()}`,
        vendeur: sellVendeur.trim(),
        whatsapp: sellWhatsapp.trim(),
        photoUrl: sellPhotoUrl || undefined,
        videoUrl: sellVideoUrl || undefined,
        ville: sellVille.trim() || 'Kinshasa',
      });
      setSellSuccess(
        tx(
          lang,
          'Produit envoyé ! Il apparaîtra sur le Marché NAYOPRO après approbation de l’Administrateur.',
          'Eloko etindami ! Ekomonana na Zando NAYOPRO nsima ya bondimi ya Admin.',
          'Product submitted! It will appear on NAYOPRO Market after Admin approval.',
          'Bidhaa imetumwa! Itaonekana kwenye Soko la NAYOPRO baada ya idhini ya Admin.'
        )
      );
      setSellNom('');
      setSellPrix('');
      setSellDescription('');
      setSellPhotoUrl('');
      setSellVideoUrl('');
      setSellMediaProgress(0);
      setSellMediaStatus('');
      setShowSellModal(false);
      setMarketMainTab('acheter');
    } catch (err) {
      setSellError(err instanceof Error ? err.message : 'Erreur lors de la publication du produit.');
    } finally {
      setSellSaving(false);
    }
  };

  return (
    <div id="marche" className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6 scroll-mt-24">
      <GlobalCommerceHub
        currentUser={currentUser || null}
        onOpenAuth={onBecomeSeller}
        onOpenExperts={onOpenExperts}
      />
      {/* En-tête Marché */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-[#00C2A8]">
            {tx(
              lang,
              'Marché NAYOPRO · Stocks, Matériaux & Produits en direct · 26 Provinces RDC',
              'Zando NAYOPRO · Stocks, Bisaleli & Biloko na direct · Ba Provinces 26 RDC',
              'NAYOPRO Market · Live Stock, Materials & Products · 26 DRC Provinces',
              'Soko NAYOPRO · Bidhaa & Vifaa Moja kwa Moja · Mikoa 26 DRC'
            )}
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl mt-1">
            {tx(
              lang,
              'Marché NAYOPRO — Produits & Matériaux',
              'Zando NAYOPRO — Biloko & Bisaleli',
              'NAYOPRO Market — Products & Materials',
              'Soko NAYOPRO — Bidhaa & Vifaa'
            )}
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 max-w-2xl">
            {tx(
              lang,
              'Achetez directement auprès des vendeurs actifs ou publiez votre produit en 30 secondes pour toucher des milliers d’acheteurs.',
              'Somba mbala moko epai ya bateki to tia eloko na yo na Zando na mbangu.',
              'Buy directly from active sellers or list your product in 30 seconds.',
              'Nunua moja kwa moja au chapisha bidhaa yako kwa sekunde 30.'
            )}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setSellError(null);
              setShowSellModal(true);
            }}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs sm:text-sm font-black whitespace-nowrap shrink-0 min-h-[44px] shadow-md"
          >
            <Plus className="w-4 h-4" />
            {tx(lang, 'Vendre un produit', 'Teka eloko moko', 'Sell a product', 'Uza bidhaa')}
          </button>
          <button
            type="button"
            onClick={onBecomeSeller}
            className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold whitespace-nowrap shrink-0 min-h-[44px]"
          >
            <Store className="w-4 h-4 text-[#00C2A8]" />
            {tx(lang, 'Boutique Pro (NAYO-VD)', 'Boutique Pro (NAYO-VD)', 'Pro Shop (NAYO-VD)', 'Duka Pro (NAYO-VD)')}
          </button>
        </div>
      </div>

      <SubscriptionStatusWidget
        currentUser={currentUser}
        compact
        contextLabel={tx(lang, 'Page Marché', 'Lokasa ya Zando', 'Market Page', 'Ukurasa wa Soko')}
        onRenewSubscription={(planId) => {
          if (onOpenSubscription) onOpenSubscription(planId);
          else onBecomeSeller();
        }}
      />

      {sellSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-700 text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            {sellSuccess}
          </span>
          <button type="button" onClick={() => setSellSuccess(null)} className="text-xs underline">
            OK
          </button>
        </div>
      )}

      {/* 2 ONGLETS EN HAUT : ACHETER / VENDRE */}
      <div className="flex bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl max-w-sm mx-auto sm:mx-0">
        <button
          type="button"
          onClick={() => setMarketMainTab('acheter')}
          className={`flex-1 py-2.5 rounded-xl font-display font-black text-xs sm:text-sm transition-all ${
            marketMainTab === 'acheter'
              ? 'bg-[#071A3E] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tr.market_buy}
        </button>
        <button
          type="button"
          onClick={() => setMarketMainTab('vendre')}
          className={`flex-1 py-2.5 rounded-xl font-display font-black text-xs sm:text-sm transition-all ${
            marketMainTab === 'vendre'
              ? 'bg-[#071A3E] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tr.market_sell}
        </button>
      </div>

      {marketMainTab === 'vendre' ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5 max-w-2xl">
          <div className="space-y-1">
            <h2 className="font-display font-black text-xl text-[#071A3E] dark:text-white">
              {tx(lang, 'Vendre un produit sur NAYOPRO', 'Teka eloko na NAYOPRO', 'Sell a product on NAYOPRO', 'Uza bidhaa kwenye NAYOPRO')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {tx(
                lang,
                'Publiez immédiatement votre produit (photo, prix, description, WhatsApp) pour apparaître en direct chez tous les acheteurs.',
                'Bimisa eloko na yo mbala moko mpo basombi nyonso bamona yango.',
                'Publish your product immediately so all buyers see it live.',
                'Chapisha bidhaa yako mara moja ionekane moja kwa moja kwa wanunuzi wote.'
              )}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                setSellError(null);
                setShowSellModal(true);
              }}
              className="min-h-[44px] px-6 py-3 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] font-black text-sm shadow-md inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              {tx(lang, 'Vendre un produit maintenant', 'Teka eloko sikoyo', 'Sell a product now', 'Uza bidhaa sasa')}
            </button>
            <button
              type="button"
              onClick={onBecomeSeller}
              className="min-h-[44px] px-5 py-3 rounded-xl bg-[#071A3E] text-white font-bold text-xs sm:text-sm"
            >
              {tr.market_publish_cta}
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Onglets Marché : Tout / Matériaux / Location Grue / Boutique */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'Tout', label: tx(lang, 'Tout le Marché', 'Zando Mobimba', 'All Market', 'Soko Lote') },
            { id: 'Matériaux', label: t.marketTabMaterials },
            { id: 'Location Grue', label: t.marketTabCrane },
            { id: 'Boutique', label: t.marketTabShop },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveCatTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors ${
              activeCatTab === tab.id
                ? 'bg-[#071A3E] text-[#FFC107] shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#071A3E] dark:text-slate-200 hover:border-[#00C2A8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Recherche & Filtres */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-end">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={tx(
                lang,
                'Rechercher : Ciment, Grue, Perceuse, Peinture, Sable...',
                'Luka : Ciment, Grue, Perceuse, Langi, Zelu...',
                'Search: Cement, Crane, Drill, Paint, Sand...',
                'Tafuta: Saruji, Kreni, Rangi, Mchanga...'
              )}
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm focus:border-[#00C2A8] focus:outline-none"
            />
          </div>

          <DrcLocationFields
            province={filterProvince}
            commune={commune}
            onChangeProvince={setFilterProvince}
            onChangeCommune={setCommune}
            provinceLabel={tx(lang, 'Province (RDC)', 'Province (RDC)', 'Province (DRC)', 'Mkoa (DRC)')}
            communeLabel={tx(lang, 'Commune du dépôt', 'Commune ya dépôt', 'Depot Commune', 'Komini ya Ghala')}
            compact
            includeAllOption
          />
        </div>

        {/* 12 CATÉGORIES DU MARCHÉ + NŒUD AUTRE DANS CHAQUE CATÉGORIE */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedMarketCatId('ALL');
                setActiveAutreCatLabel(null);
                setKeyword('');
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-black whitespace-nowrap shrink-0 transition-colors ${
                selectedMarketCatId === 'ALL' && !keyword
                  ? 'bg-[#071A3E] text-[#FFC107]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
              }`}
            >
              {tx(lang, 'Toutes (12 Catégories)', 'Nyonso (12)', 'All (12 Categories)', 'Zote (12)')}
            </button>
            {MARKET_CATEGORIES_12.map((cat) => {
              const active = selectedMarketCatId === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedMarketCatId(active ? 'ALL' : cat.id);
                    setActiveAutreCatLabel(null);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-[#071A3E] text-[#FFC107] shadow-xs'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          {selectedMarketCatId !== 'ALL' && (
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-2">
              {(() => {
                const cat = MARKET_CATEGORIES_12.find((c) => c.id === selectedMarketCatId);
                if (!cat) return null;
                return (
                  <>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {cat.subItems.map((sub) => {
                        const isAutre = sub === 'AUTRE';
                        const isSubActive = isAutre
                          ? activeAutreCatLabel === cat.label
                          : keyword.toLowerCase() === sub.toLowerCase();
                        return (
                          <button
                            key={sub}
                            type="button"
                            onClick={() => {
                              if (isAutre) {
                                setActiveAutreCatLabel(activeAutreCatLabel === cat.label ? null : cat.label);
                              } else {
                                setActiveAutreCatLabel(null);
                                setKeyword(keyword.toLowerCase() === sub.toLowerCase() ? '' : sub);
                              }
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-black transition-colors ${
                              isAutre
                                ? isSubActive
                                  ? 'bg-[#FFC107] text-[#071A3E] ring-2 ring-[#071A3E]'
                                  : 'bg-amber-100 text-amber-900 border border-amber-300 hover:bg-amber-200'
                                : isSubActive
                                  ? 'bg-[#00C2A8] text-[#071A3E]'
                                  : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                            }`}
                          >
                            {isAutre ? '+ AUTRE (Préciser)' : sub}
                          </button>
                        );
                      })}
                    </div>

                    {activeAutreCatLabel === cat.label && (
                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          value={autreCustomText}
                          onChange={(e) => {
                            setAutreCustomText(e.target.value);
                            setKeyword(e.target.value);
                          }}
                          placeholder={`Précisez votre besoin AUTRE dans ${cat.label}...`}
                          className="flex-1 h-10 px-3 rounded-xl border border-amber-300 bg-white dark:bg-slate-900 text-xs dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (autreCustomText.trim()) {
                              setDemandNeed(`[${cat.label} · AUTRE] ${autreCustomText.trim()}`);
                              setKeyword(autreCustomText.trim());
                            }
                          }}
                          className="h-10 px-4 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black whitespace-nowrap"
                        >
                          Rechercher / Demander
                        </button>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          )}
        </div>
      </div>

      {reserveSuccess && !reserveItem && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {reserveSuccess}
          </span>
          <button type="button" onClick={() => setReserveSuccess(null)} className="text-xs underline">
            OK
          </button>
        </div>
      )}

      {/* Grille des Produits ou Formulaire Demande Fallback */}
      {filtered.length === 0 ? (
        <form
          noValidate
          onSubmit={(e) => void handleLeaveMaterialDemand(e)}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-[#00C2A8]/50 p-6 sm:p-8 space-y-4"
        >
          <div className="flex items-start gap-3">
            <ShoppingBag className="w-7 h-7 text-[#00C2A8] shrink-0" />
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#071A3E] dark:text-white">
                {tx(
                  lang,
                  'Aucun produit direct trouvé — Laisser ma demande à NAYOPRO',
                  'Eloko emonani te — Tika likambo na yo na NAYOPRO',
                  'No direct product found — Send my request to NAYOPRO',
                  'Hakuna bidhaa iliyopatikana — Tuma ombi kwa NAYOPRO'
                )}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {tx(
                  lang,
                  'Indiquez les matériaux et le tonnage recherchés, un vendeur NAYOPRO disponible vous contactera vite.',
                  'Koma bisaleli mpe bozito oyo oluki, moteki ya NAYOPRO akobenga yo mbangu.',
                  'Specify the materials and quantity needed; an available NAYOPRO seller will contact you fast.',
                  'Taja vifaa na kiasi unachohitaji; muuzaji wa NAYOPRO atawasiliana nawe haraka.'
                )}
              </p>
            </div>
          </div>

          {demandSent && (
            <p className="p-3 rounded-xl bg-[#00C2A8]/15 text-xs font-bold text-[#071A3E] dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00C2A8]" />
              {demandSent}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <input
                id="market-demand-need"
                type="text"
                required
                value={demandNeed}
                onChange={(e) => {
                  setDemandNeed(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, 'market-demand-need': '' }));
                }}
                placeholder={tx(
                  lang,
                  'Ex: 20 tonnes de sable + 50 sacs ciment...',
                  'Ndakisa: 20 tonnes ya zelu + 50 sacs ciment...',
                  'E.g.: 20 tons sand + 50 bags cement...',
                  'Mfano: tani 20 za mchanga + mifuko 50 ya saruji...'
                )}
                className={fieldErrorClass(
                  Boolean(fieldErrors['market-demand-need']),
                  'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm'
                )}
              />
              <FieldErrorText message={fieldErrors['market-demand-need']} />
            </div>
            <input
              type="tel"
              value={demandPhone}
              onChange={(e) => setDemandPhone(e.target.value)}
              placeholder={t.problemWhatsappLabel}
              className="rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-mono-num"
            />
          </div>
          <button
            type="submit"
            disabled={sending || isLocked('market-demand')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#071A3E] disabled:opacity-60 text-white text-xs font-extrabold"
          >
            <BusyLabel
              busy={sending || isLocked('market-demand')}
              label={tx(lang, 'Laisser ma demande à NAYOPRO', 'Tinda likambo na NAYOPRO', 'Send my request to NAYOPRO', 'Tuma ombi kwa NAYOPRO')}
              loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
              icon={<Send className="w-3.5 h-3.5 text-[#00C2A8]" />}
            />
          </button>
        </form>
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filtered.map((mat) => {
              const photoSrc = mat.photoDataUrl || mat.photoUrl;
              const rawPhone = mat.whatsapp || mat.sellerPhone;
              const hasDirectPhone = hasCardPhone(rawPhone);
              const contactHref = hasDirectPhone
                ? buildCardWhatsappUrl(
                    rawPhone,
                    `Bonjour ${mat.supplier}, je veux commander "${mat.name}" (${mat.priceCdf.toLocaleString('fr-FR')} CDF) vu sur NAYOPRO.`
                  )
                : '';
              return (
                <div
                  key={mat.id}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3.5 hover:border-[#00C2A8] transition-colors shadow-xs"
                >
                  <div>
                    {!lightMode &&
                      ((mat.videoUrl || mat.videoDataUrl) ? (
                        <video
                          src={mat.videoUrl || mat.videoDataUrl}
                          poster={photoSrc || undefined}
                          controls
                          playsInline
                          preload="metadata"
                          className="w-full h-40 object-cover rounded-xl border border-slate-100 dark:border-slate-800 bg-black"
                        />
                      ) : photoSrc && !failedProductPhotos[mat.id] ? (
                        <img
                          src={photoSrc}
                          alt={mat.name}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedProductPhotos((p) => ({ ...p, [mat.id]: true }))}
                          className="w-full h-40 object-cover rounded-xl border border-slate-100 dark:border-slate-800"
                        />
                      ) : (
                        <MaterialVisual visualKey={mat.visualKey} name={mat.name} />
                      ))}
                    <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="inline-flex items-center gap-1 truncate">
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        {mat.province ? `${mat.province} · ` : ''}
                        {mat.stockCommune || mat.commune}
                      </span>
                      <span className="shrink-0 font-semibold">{formatPubDate(mat.createdAt)}</span>
                    </div>
                    <h2 className="font-display font-black text-base text-slate-900 dark:text-white mt-1 leading-snug">{translateDynamicContent(mat.name, lang)}</h2>
                    <p className="text-xs font-semibold text-[#071A3E] dark:text-[#00C2A8] mt-1 truncate">
                      {tx(lang, 'Vendeur', 'Moteki', 'Seller', 'Muuzaji')} : {translateDynamicContent(mat.supplier, lang)}
                      {mat.stockQuantityLabel ? ` · ${tx(lang, 'Stock', 'Stock', 'Stock', 'Akiba')} : ${mat.stockQuantityLabel}` : ''}
                    </p>
                    <p className="text-xs font-mono-num font-bold text-slate-600 dark:text-emerald-300 mt-0.5 truncate">
                      {hasDirectPhone
                        ? `WhatsApp : ${formatWhatsappDisplay(rawPhone)}`
                        : tx(lang, 'Contact : Via la plateforme', 'Boyokani : Na nzela ya plateforme', 'Contact: Via platform', 'Mawasiliano: Kupitia jukwaa')}
                    </p>
                    {mat.isRental && (
                      <div className="mt-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-[11px] font-bold text-amber-950 dark:text-amber-200 space-y-0.5">
                        <div>{tx(lang, 'Location matériel disponible', 'Kofutela bisaleli ezali', 'Equipment rental available', 'Ukodishaji vifaa unapatikana')}</div>
                        <div className="font-mono-num">
                          {mat.pricePerHourCdf ? `${tx(lang, 'Heure', 'Ngonga', 'Hour', 'Saa')} : ${mat.pricePerHourCdf.toLocaleString('fr-FR')} CDF` : ''}
                          {mat.pricePerHourCdf && mat.pricePerDayCdf ? ' · ' : ''}
                          {mat.pricePerDayCdf ? `${tx(lang, 'Jour', 'Mokolo', 'Day', 'Siku')} : ${mat.pricePerDayCdf.toLocaleString('fr-FR')} CDF` : ''}
                          {mat.cautionCdf ? ` · ${tx(lang, 'Caution', 'Garantie', 'Deposit', 'Amana')} : ${mat.cautionCdf.toLocaleString('fr-FR')} CDF` : ''}
                        </div>
                      </div>
                    )}
                    {mat.deliveryToday && (
                      <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mt-1 inline-flex items-center gap-1">
                        <Truck className="w-3.5 h-3.5" />
                        {tx(lang, 'Livraison possible aujourd’hui', 'Livraison ekoki lelo', 'Same-day delivery available', 'Uwasilishaji leo unapatikana')}
                      </p>
                    )}
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">{mat.description}</p>
                    <MultiPrice amountCdf={mat.priceCdf} size="md" className="mt-2.5" />
                  </div>

                  <div className="space-y-2">
                    {hasDirectPhone && contactHref ? (
                      <a
                        href={contactHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => onOrderMaterial(mat)}
                        className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-sm font-black flex items-center justify-center gap-2 shadow-xs transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        {tx(lang, 'Contacter', 'Benga', 'Contact', 'Wasiliana')}
                      </a>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onOrderMaterial(mat);
                          if (onContactSeller) {
                            onContactSeller(mat);
                          } else {
                            setReserveItem(mat);
                            setReserveQty(1);
                            setReserveSuccess(null);
                            setReserveError(null);
                          }
                        }}
                        className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-sm font-black flex items-center justify-center gap-2 shadow-xs transition-colors"
                      >
                        <MessageSquareText className="w-4 h-4" />
                        {tx(lang, 'Contacter via la plateforme', 'Solola na plateforme', 'Contact via platform', 'Wasiliana kupitia jukwaa')}
                      </button>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setReserveItem(mat);
                          setReserveQty(1);
                          setReserveSuccess(null);
                          setReserveError(null);
                        }}
                        className={`${hasDirectPhone ? '' : 'col-span-2 '}min-h-[40px] rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black flex items-center justify-center gap-1.5 transition-colors`}
                      >
                        <ShoppingBag className="w-3.5 h-3.5" />
                        {tx(lang, 'Réserver', 'Bomba', 'Reserve', 'Hifadhi')}
                      </button>
                      {hasDirectPhone && (
                        <a
                          href={getContactGoUrl('material', mat.id, 'tel', undefined, 'market')}
                          className="min-h-[40px] rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-slate-800 transition-colors"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {t.callNormalBtn}
                        </a>
                      )}
                    </div>
                    {onRequestSellerQuote && (
                      <button
                        type="button"
                        onClick={() => onRequestSellerQuote(mat)}
                        className="w-full min-h-[38px] rounded-xl border border-[#071A3E] dark:border-slate-600 text-[#071A3E] dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <ClipboardList className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'Demander un Devis', 'Senga Devis', 'Request Quote', 'Omba Bei')}
                      </button>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      {onContactSeller && (
                        <button
                          type="button"
                          onClick={() => onContactSeller(mat)}
                          className="min-h-[38px] rounded-xl bg-[#071A3E] text-white text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-[#0A2A5E] transition-colors"
                        >
                          <MessageSquareText className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {tx(lang, 'Discuter', 'Solola', 'Chat', 'Ongea')}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => toggleFollowId(mat.sellerId || mat.id)}
                        className={`min-h-[38px] rounded-xl text-xs font-black flex items-center justify-center gap-1.5 transition-colors ${
                          onContactSeller ? '' : 'col-span-2'
                        } ${
                          isFollowingId(mat.sellerId || mat.id)
                            ? 'bg-[#071A3E] text-[#FFC107]'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                        }`}
                      >
                        <Heart className={`w-3.5 h-3.5 ${isFollowingId(mat.sellerId || mat.id) ? 'fill-[#FFC107] text-[#FFC107]' : ''}`} />
                        <span>{isFollowingId(mat.sellerId || mat.id) ? 'Suivi ✓' : 'Suivre'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {hasMoreMaterials && onLoadMoreMaterials && (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={onLoadMoreMaterials}
                className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white font-black text-xs sm:text-sm shadow-sm transition-colors"
              >
                {tx(lang, 'Charger 20 produits suivants', 'Tala biloko 20 mosusu', 'Load 20 more products', 'Pakia bidhaa 20 zaidi')}
              </button>
            </div>
          )}
        </div>
      )}

      {/* LOCATION D'ENGINS BTP (GRUE, BÉTONNIÈRE, CAMION BENNE...) */}
      {machineryFleet.length > 0 && (
        <section id="louer" className="pt-4 space-y-4 scroll-mt-24">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Parc Officiel NAYOPRO RDC', 'Parc ya Solo NAYOPRO RDC', 'Official NAYOPRO DRC Fleet', 'Kikosi Rasmi NAYOPRO DRC')}
                </p>
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#071A3E] dark:text-white">
                  {tx(
                    lang,
                    "Location d'Engins BTP (Grue, Bétonnière, Camion Benne...)",
                    'Kofutela Ba Engins BTP (Grue, Bétonnière, Camion Benne...)',
                    'Heavy Equipment Rental (Crane, Mixer, Dump Truck...)',
                    'Ukodishaji Mitambo ya Ujenzi (Kreni, Mchanganyaji, Lori...)'
                  )}
                </h2>
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl">
                {machineryFleet.filter((m) => m.status === 'DISPO').length} {tx(lang, 'disponible(s)', 'ezali', 'available', 'zinapatikana')} / {machineryFleet.length}
              </span>
            </div>

            {rentSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{rentSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {machineryFleet.map((eng) => {
                const statusBadge =
                  eng.status === 'DISPO'
                    ? 'bg-emerald-100 text-emerald-800'
                    : eng.status === 'LOUÉ'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-red-100 text-red-700';
                return (
                  <div
                    key={eng.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col justify-between gap-3 bg-[#F5F7FB]/50 dark:bg-slate-800/50"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500 uppercase">{eng.category}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${statusBadge}`}>
                          {eng.status === 'DISPO'
                            ? tx(lang, 'DISPO', 'EZALI', 'AVAILABLE', 'INAPATIKANA')
                            : eng.status === 'LOUÉ'
                              ? tx(lang, 'LOUÉ', 'EFUTELAMI', 'RENTED', 'IMEKODISHWA')
                              : tx(lang, 'EN MAINTENANCE', 'EZOBONGISAMA', 'MAINTENANCE', 'MATENGENEZO')}
                        </span>
                      </div>
                      {eng.photoDataUrl ? (
                        <img
                          src={eng.photoDataUrl}
                          alt={eng.name}
                          className="w-full h-36 object-cover rounded-xl border border-slate-200"
                        />
                      ) : (
                        <div className="h-28 rounded-xl bg-[#071A3E] text-white flex flex-col items-center justify-center gap-1.5">
                          <Truck className="w-8 h-8 text-[#00C2A8]" />
                          <span className="text-[11px] font-bold text-slate-200">{eng.category}</span>
                        </div>
                      )}
                      <h3 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white">{eng.name}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        <span>{eng.province} · {eng.commune}</span>
                        {eng.operatorIncluded && (
                          <span className="ml-1 text-[#071A3E] dark:text-[#FFC107] font-bold">
                            · {tx(lang, 'Chauffeur inclus', 'Na Chauffeur', 'Driver included', 'Dereva yumo')}
                          </span>
                        )}
                      </p>
                      {eng.description && <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{eng.description}</p>}
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase">
                          {tx(lang, 'Tarif Journalier', 'Ntalo ya Mokolo', 'Daily Rate', 'Bei ya Siku')}
                        </p>
                        <MultiPrice amountCdf={eng.pricePerDayCdf} size="sm" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRentError(null);
                          setRentSuccess(null);
                          setBookingMachine(eng);
                          setRentClientName(currentUser?.name || '');
                          setRentClientPhone(currentUser?.phone || '');
                          setRentCommune(currentUser?.commune || eng.commune);
                        }}
                        className="min-h-[42px] rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'Louer cet engin', 'Futela engin oyo', 'Rent this machine', 'Kodi mtambo huu')}
                      </button>
                      <a
                        href={buildWhatsAppLink(
                          tx(
                            lang,
                            `Bonjour NAYOPRO, je veux louer l'engin : ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/jour à ${eng.commune}).`,
                            `Mbote NAYOPRO, nalingi kofutela engin : ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/mokolo na ${eng.commune}).`,
                            `Hello NAYOPRO, I want to rent: ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/day in ${eng.commune}).`,
                            `Habari NAYOPRO, nataka kukodi: ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/siku huko ${eng.commune}).`
                          )
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {t.whatsappBtn}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Modal Réservation Engin */}
      {bookingMachine && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            noValidate
            onSubmit={(e) => void handleConfirmMachineryBooking(e)}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-700 shadow-2xl text-xs my-auto"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-[#00C2A8] uppercase">
                  {tx(lang, 'Réservation Engin BTP', 'Kobomba Engin BTP', 'Equipment Booking', 'Uhifadhi wa Mtambo')}
                </p>
                <h3 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white">{bookingMachine.name}</h3>
              </div>
              <button type="button" onClick={() => setBookingMachine(null)} className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {rentError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                {rentError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rent-start-date" className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Date début *', 'Mokolo ya kobanda *', 'Start date *', 'Tarehe ya kuanza *')}
                </label>
                <input
                  id="rent-start-date"
                  type="date"
                  required
                  value={rentStartDate}
                  onChange={(e) => {
                    setRentStartDate(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-start-date': '' }));
                  }}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-start-date']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-start-date']} />
              </div>
              <div>
                <label htmlFor="rent-end-date" className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Date fin *', 'Mokolo ya kosila *', 'End date *', 'Tarehe ya mwisho *')}
                </label>
                <input
                  id="rent-end-date"
                  type="date"
                  required
                  value={rentEndDate}
                  onChange={(e) => {
                    setRentEndDate(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-end-date': '' }));
                  }}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-end-date']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-end-date']} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rent-client-name" className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Nom complet', 'Kombo mobimba', 'Full name', 'Jina kamili')}
                </label>
                <input
                  id="rent-client-name"
                  type="text"
                  required
                  value={rentClientName}
                  onChange={(e) => {
                    setRentClientName(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-client-name': '' }));
                  }}
                  placeholder={tx(lang, 'Votre nom', 'Kombo na yo', 'Your name', 'Jina lako')}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-client-name']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-client-name']} />
              </div>
              <div>
                <label htmlFor="rent-client-phone" className="block font-bold text-slate-700 mb-1">WhatsApp *</label>
                <input
                  id="rent-client-phone"
                  type="tel"
                  required
                  value={rentClientPhone}
                  onChange={(e) => {
                    setRentClientPhone(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-client-phone': '' }));
                  }}
                  placeholder="+243..."
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-client-phone']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-client-phone']} />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Commune du chantier', 'Commune ya mosala', 'Site commune', 'Wilaya ya kazi')}
              </label>
              <input
                type="text"
                value={rentCommune}
                onChange={(e) => setRentCommune(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Précisions chantier (optionnel)', 'Makambo ya mosala (soki olingi)', 'Site notes (optional)', 'Maelezo ya kazi (hiari)')}
              </label>
              <input
                type="text"
                value={rentNotes}
                onChange={(e) => setRentNotes(e.target.value)}
                placeholder={tx(lang, 'Ex: Chantier immeuble R+3...', 'Ndakisa: Ndako ya etaje R+3...', 'E.g., 3-story building site...', 'Mfano: Ujenzi wa ghorofa 3...')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <PaymentMethodsPanel
              includeCash
              compact
              selected={rentPaymentOperator}
              onSelect={setRentPaymentOperator}
            />

            <button
              type="submit"
              disabled={rentBusy || isLocked('market-rent')}
              className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] disabled:opacity-60 text-[#071A3E] font-extrabold hover:bg-[#00d4b7] inline-flex items-center justify-center"
            >
              <BusyLabel
                busy={rentBusy || isLocked('market-rent')}
                label={tx(lang, 'Confirmer la réservation', 'Ndima kobomba', 'Confirm booking', 'Thibitisha uhifadhi')}
                loadingText={tx(lang, 'Chargement...', 'Ezali kotala...', 'Loading...', 'Inapakia...')}
              />
            </button>
          </form>
        </div>
      )}

      {/* Modal Ajouter / Réserver Produit avec 5 Moyens de Paiement + Cash */}
      {reserveItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            noValidate
            onSubmit={(e) => void handleConfirmReserve(e)}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 border border-slate-200 dark:border-slate-700 shadow-2xl text-xs my-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-[#00C2A8] uppercase">{t.addReserveBtn}</p>
                <h3 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white">
                  {reserveItem.name}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tx(lang, 'Boutique', 'Magasin', 'Shop', 'Duka')} : {reserveItem.supplier} · {reserveItem.commune}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReserveItem(null);
                  onClearInitialReserve?.();
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {reserveSuccess ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold flex items-start gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{reserveSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReserveItem(null);
                    onClearInitialReserve?.();
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#071A3E] text-white font-black"
                >
                  {tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
                </button>
              </div>
            ) : (
              <>
                {reserveError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                    {reserveError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reserve-qty" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      {tx(lang, 'Quantité', 'Motango', 'Quantity', 'Kiasi')} ({reserveItem.unit})
                    </label>
                    <input
                      id="reserve-qty"
                      type="number"
                      min={1}
                      max={999}
                      required
                      value={reserveQty}
                      onChange={(e) => {
                        setReserveQty(Math.max(1, Number(e.target.value) || 1));
                        setFieldErrors((prev) => ({ ...prev, 'reserve-qty': '' }));
                      }}
                      className={fieldErrorClass(
                        Boolean(fieldErrors['reserve-qty']),
                        'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2 font-mono-num'
                      )}
                    />
                    <FieldErrorText message={fieldErrors['reserve-qty']} />
                  </div>
                  <div>
                    <label htmlFor="reserve-commune" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      {tx(lang, 'Commune livraison', 'Commune ya komema', 'Delivery commune', 'Wilaya ya kupeleka')}
                    </label>
                    <input
                      id="reserve-commune"
                      type="text"
                      required
                      value={reserveCommune}
                      onChange={(e) => {
                        setReserveCommune(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, 'reserve-commune': '' }));
                      }}
                      className={fieldErrorClass(
                        Boolean(fieldErrors['reserve-commune']),
                        'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2'
                      )}
                    />
                    <FieldErrorText message={fieldErrors['reserve-commune']} />
                  </div>
                </div>

                <div>
                  <label htmlFor="reserve-phone" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {tx(lang, 'Votre numéro WhatsApp', 'Nimero na yo ya WhatsApp', 'Your WhatsApp number', 'Nambari yako ya WhatsApp')}
                  </label>
                  <input
                    id="reserve-phone"
                    type="tel"
                    value={reservePhone}
                    onChange={(e) => {
                      setReservePhone(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, 'reserve-phone': '' }));
                    }}
                    placeholder="+243..."
                    className={fieldErrorClass(
                      Boolean(fieldErrors['reserve-phone']),
                      'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2 font-mono-num'
                    )}
                  />
                  <FieldErrorText message={fieldErrors['reserve-phone']} />
                </div>

                {(() => {
                  const unitCdf = reserveItem.isRental && reserveItem.pricePerDayCdf ? reserveItem.pricePerDayCdf : reserveItem.priceCdf;
                  const totalCdf = unitCdf * reserveQty;
                  const commission20Cdf = Math.round(totalCdf * 0.2);
                  const vendor80Cdf = totalCdf - commission20Cdf;
                  const sPhone = (reserveItem.sellerPhone || '').replace(/\D/g, '');
                  let wallet: { activated: boolean; walletNumber: string; matricule?: string; vendorName?: string } | undefined;
                  try {
                    const rawWallets = localStorage.getItem('nayopro_vendor_wallets');
                    const walletMap = rawWallets ? (JSON.parse(rawWallets) as Record<string, { activated: boolean; walletNumber: string; matricule?: string; vendorName?: string }>) : {};
                    wallet = Object.values(walletMap).find(
                      (w) =>
                        w?.activated &&
                        ((sPhone && (w.walletNumber || '').replace(/\D/g, '').includes(sPhone.slice(-8))) ||
                          (w.vendorName || '').toLowerCase() === (reserveItem.supplier || '').toLowerCase())
                    );
                  } catch {
                    // ignore
                  }
                  const kyc = getKycSubmissions().find(
                    (k) =>
                      (k.status === 'VALIDE' || k.isWalletActivated) &&
                      ((sPhone && k.phone.replace(/\D/g, '').includes(sPhone.slice(-8))) ||
                        k.fullName.toLowerCase() === (reserveItem.supplier || '').toLowerCase())
                  );
                  const walletReady = Boolean(wallet || kyc || reserveItem.sellerId?.startsWith('sel-'));
                  const officialNumber = wallet?.walletNumber || kyc?.activatedWalletNumber || kyc?.phone || reserveItem.sellerPhone || '';
                  const sellerMatricule = wallet?.matricule || kyc?.matricule || 'NAYO-VD-ACTIF';

                  return (
                    <div className="space-y-3">
                      <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 space-y-1.5">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-slate-600 dark:text-slate-300">
                            {tx(lang, 'Total estimé', 'Total ya mosolo', 'Estimated total', 'Jumla inayokadiriwa')}
                          </span>
                          <span className="font-black text-base text-[#071A3E] dark:text-[#FFC107] font-mono-num">
                            {formatPrimary(totalCdf)}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 border-t border-slate-200 dark:border-slate-700 pt-1">
                          <span>Commission NAYO PRO (20%) : <strong className="text-amber-600">{formatPrimary(commission20Cdf)}</strong></span>
                          <span>Part Vendeur (80%) : <strong className="text-emerald-600">{formatPrimary(vendor80Cdf)}</strong></span>
                        </div>
                      </div>

                      {/* BANDE PROTECTION PAIEMENT NAYO PRO */}
                      <div className="p-3 rounded-xl bg-[#071A3E] text-white text-[11px] space-y-1.5">
                        <p className="font-black text-[#FFC107] flex items-center gap-1.5">
                          <ShieldCheck className="w-4 h-4 text-[#00C2A8] shrink-0" />
                          <span>Paye par NAYO PRO = Tu es protégé · Paye dehors = C’est ton risque</span>
                        </p>
                        <div className="flex items-center justify-between bg-white/10 rounded-lg px-2.5 py-1.5">
                          <div className="flex items-center gap-2 min-w-0">
                            <Wallet className="w-4 h-4 text-[#00C2A8] shrink-0" />
                            <div className="min-w-0">
                              <p className="font-bold truncate">{reserveItem.supplier} · {sellerMatricule}</p>
                              <p className="font-mono-num text-[#FFC107]">
                                {walletReady ? `Wallet officiel activé : ${officialNumber}` : 'Wallet non encore activé par Admin'}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>

                      <label className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-emerald-50/60 dark:bg-emerald-950/30 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={reservePayByNayo}
                          onChange={(e) => setReservePayByNayo(e.target.checked)}
                          className="accent-[#00C2A8] w-4 h-4"
                        />
                        <span className="font-bold text-slate-800 dark:text-slate-200">
                          Payer maintenant par NAYO PRO &amp; Envoyer la preuve (Capture)
                        </span>
                      </label>

                      {reservePayByNayo && (
                        <div className="p-3 rounded-xl border border-[#00C2A8]/50 bg-slate-50 dark:bg-slate-800/60 space-y-2.5">
                          {!walletReady && (
                            <div className="p-2 rounded-lg bg-red-50 text-red-700 font-bold flex items-center gap-1.5">
                              <AlertTriangle className="w-4 h-4 shrink-0" />
                              <span>Vendeur non vérifié : paiement NAYO PRO refusé sur ce numéro.</span>
                            </div>
                          )}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <div>
                              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Référence ID SMS *</label>
                              <input
                                type="text"
                                value={reserveTxRef}
                                onChange={(e) => setReserveTxRef(e.target.value)}
                                placeholder="Ex: MP26121690812"
                                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-900 px-2.5 font-mono-num"
                              />
                            </div>
                            <div>
                              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">Date &amp; heure capture *</label>
                              <input
                                type="datetime-local"
                                value={reservePayDate}
                                onChange={(e) => setReservePayDate(e.target.value)}
                                className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 dark:bg-slate-900 px-2.5"
                              />
                            </div>
                          </div>
                          <div>
                            <label className="w-full h-10 rounded-lg border border-dashed border-[#00C2A8] bg-white dark:bg-slate-900 px-3 flex items-center justify-center gap-2 cursor-pointer font-bold text-[#071A3E] dark:text-white">
                              <Upload className="w-4 h-4 text-[#00C2A8]" />
                              <span>{reserveCaptureUrl ? tx(lang, 'Capture Mobile Money chargée ✓', 'Capture Mobile Money etiami ✓', 'Mobile Money screenshot uploaded ✓', 'Picha ya Mobile Money imepakiwa ✓') : tx(lang, 'Envoyer la preuve (Capture d’écran) *', 'Tinda preuve (Capture d’écran) *', 'Upload proof (Screenshot) *', 'Pakia uthibitisho (Picha) *')}</span>
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={async (ev) => {
                                  const file = ev.target.files?.[0];
                                  if (!file) return;
                                  try {
                                    const dataUrl = await compressImageFile(file, 900, 0.78);
                                    setReserveCaptureUrl(dataUrl);
                                    setReserveError(null);
                                  } catch {
                                    setReserveError(tx(lang, 'Impossible de lire l’image de capture.', 'Ekoki te kotanga fɔtɔ ya capture.', 'Unable to read screenshot image.', 'Imeshindwa kusoma picha.'));
                                  }
                                }}
                              />
                            </label>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })()}

                <PaymentMethodsPanel
                  includeCash
                  compact
                  selected={reserveOperator}
                  onSelect={setReserveOperator}
                />

                <button
                  type="submit"
                  disabled={reserveBusy || isLocked('market-reserve')}
                  className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 disabled:opacity-60 text-[#071A3E] font-black inline-flex items-center justify-center"
                >
                  <BusyLabel
                    busy={reserveBusy || isLocked('market-reserve')}
                    label={
                      reservePayByNayo
                        ? 'Envoyer la preuve & Confirmer (Protégé)'
                        : tx(lang, 'Confirmer ma commande / réservation', 'Ndima commande / kobomba', 'Confirm order / booking', 'Thibitisha oda / uhifadhi')
                    }
                    loadingText={tx(lang, 'Chargement...', 'Ezondima...', 'Loading...', 'Inapakia...')}
                  />
                </button>
              </>
            )}
          </form>
        </div>
      )}
      </>
      )}

      {/* Modal Vendre un produit (Direct Firestore collection 'produits_marche') */}
      {showSellModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center pt-safe sm:p-4 sm:pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={(e) => void handleDirectSellSubmit(e)}
            className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl p-5 pb-safe sm:p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-700 mt-auto sm:my-auto text-xs max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-none overflow-y-auto sm:overflow-visible overscroll-contain"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-[#00C2A8] uppercase">NAYOPRO Marché · Temps réel</p>
                <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                  {tx(lang, 'Vendre un produit', 'Teka eloko moko', 'Sell a product', 'Uza bidhaa')}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSellModal(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {sellError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                {sellError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Nom du produit *', 'Kombo ya eloko *', 'Product name *', 'Jina la bidhaa *')}
                </label>
                <input
                  type="text"
                  required
                  value={sellNom}
                  onChange={(e) => setSellNom(e.target.value)}
                  placeholder="Ex: Ciment PPC 50kg, Perceuse..."
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Prix (CDF) *', 'Ntalo (CDF) *', 'Price (CDF) *', 'Bei (CDF) *')}
                </label>
                <input
                  type="number"
                  min={100}
                  required
                  value={sellPrix}
                  onChange={(e) => setSellPrix(e.target.value)}
                  placeholder="Ex: 28500"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Nom du vendeur *', 'Kombo ya moteki *', 'Seller name *', 'Jina la muuzaji *')}
                </label>
                <input
                  type="text"
                  required
                  value={sellVendeur}
                  onChange={(e) => setSellVendeur(e.target.value)}
                  placeholder="Ex: Quincaillerie Limete"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'WhatsApp *', 'WhatsApp *', 'WhatsApp *', 'WhatsApp *')}
                </label>
                <input
                  type="tel"
                  required
                  value={sellWhatsapp}
                  onChange={(e) => setSellWhatsapp(e.target.value)}
                  placeholder="+243 8XX XXX XXX"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Ville / Commune', 'Engumba / Commune', 'City / Area', 'Mji / Eneo')}
                </label>
                <input
                  type="text"
                  value={sellVille}
                  onChange={(e) => setSellVille(e.target.value)}
                  placeholder="Kinshasa · Limete"
                  className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 text-sm"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Photo du produit (max 50 Mo)', 'Photo ya eloko (max 50 Mo)', 'Product photo (max 50 MB)', 'Picha ya bidhaa (MB 50)')}
                </label>
                <label className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 flex items-center gap-2 cursor-pointer font-bold text-[#071A3E] dark:text-white">
                  <Upload className="w-4 h-4 text-[#00C2A8] shrink-0" />
                  <span className="truncate">
                    {sellPhotoUrl
                      ? tx(lang, 'Photo prête ✓', 'Photo ezali ✓', 'Photo ready ✓', 'Picha tayari ✓')
                      : tx(lang, 'Choisir une photo', 'Pona photo', 'Choose photo', 'Chagua picha')}
                  </span>
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={sellMediaUploading}
                    onChange={(e) => {
                      void handleSellPhotoUpload(e.target.files?.[0] || null);
                      e.currentTarget.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                  {tx(lang, 'Vidéo produit (optionnel, max 500 Mo / 5 min)', 'Video ya eloko (max 500 Mo / 5 min)', 'Product video (optional, max 500 MB / 5 min)', 'Video ya bidhaa (MB 500 / dk 5)')}
                </label>
                <label className="w-full h-11 rounded-xl border border-dashed border-amber-400 bg-amber-50/50 dark:bg-slate-800 px-3 flex items-center gap-2 cursor-pointer font-bold text-[#071A3E] dark:text-white">
                  <Video className="w-4 h-4 text-amber-600 shrink-0" />
                  <span className="truncate">
                    {sellVideoUrl
                      ? tx(lang, 'Vidéo prête ✓', 'Video ezali ✓', 'Video ready ✓', 'Video tayari ✓')
                      : tx(lang, 'Ajouter une vidéo (compression auto)', 'Bakisa video', 'Add a video (auto-compress)', 'Ongeza video')}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                    disabled={sellMediaUploading}
                    onChange={(e) => {
                      void handleSellVideoUpload(e.target.files?.[0] || null);
                      e.currentTarget.value = '';
                    }}
                    className="hidden"
                  />
                </label>
                <p className="mt-1 text-[11px] font-semibold text-slate-500">{MEDIA_UPLOAD_LIMIT_BANNER}</p>
              </div>
            </div>

            {(sellMediaUploading || sellMediaProgress > 0) && (
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-[#00C2A8]/50 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-[#071A3E] dark:text-white">
                  <span className="truncate">{sellMediaStatus || 'Envoi en cours...'}</span>
                  <span className="font-mono-num">{sellMediaProgress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                  <div
                    className="h-full bg-[#00C2A8] transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(0, sellMediaProgress))}%` }}
                  />
                </div>
              </div>
            )}

            {(sellPhotoUrl || sellVideoUrl) && (
              <div className="flex flex-wrap items-center gap-3">
                {sellPhotoUrl && (
                  <div className="flex items-center gap-2">
                    <img src={sellPhotoUrl} alt="Aperçu produit" className="w-16 h-16 rounded-xl object-cover border border-slate-200" />
                    <button
                      type="button"
                      onClick={() => setSellPhotoUrl('')}
                      className="text-xs font-bold text-red-600 underline"
                    >
                      {tx(lang, 'Retirer la photo', 'Longola photo', 'Remove photo', 'Ondoa picha')}
                    </button>
                  </div>
                )}
                {sellVideoUrl && (
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-emerald-700">Vidéo jointe ✓</span>
                    <button
                      type="button"
                      onClick={() => setSellVideoUrl('')}
                      className="text-xs font-bold text-red-600 underline"
                    >
                      Retirer vidéo
                    </button>
                  </div>
                )}
              </div>
            )}

            <div>
              <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                {tx(lang, 'Description du produit', 'Ndimbola ya eloko', 'Product description', 'Maelezo ya bidhaa')}
              </label>
              <textarea
                rows={2}
                value={sellDescription}
                onChange={(e) => setSellDescription(e.target.value)}
                placeholder={tx(lang, 'Ex: Neuf en carton, livraison possible à Kinshasa...', 'Ndakisa: Ya sika, livraison ekoki...', 'E.g. Brand new, delivery available...', 'Mfano: Mpya, uwasilishaji upo...')}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={sellSaving || sellMediaUploading}
              className="w-full min-h-[46px] rounded-xl bg-[#FFC107] hover:bg-amber-300 disabled:opacity-60 text-[#071A3E] font-black text-sm shadow-md"
            >
              {sellSaving
                ? tx(lang, 'Publication en cours...', 'Ezali kobimisa...', 'Publishing...', 'Inachapisha...')
                : sellMediaUploading
                  ? `${tx(lang, 'Chargement média', 'Ezali kotya média', 'Uploading media', 'Inapakia media')} ${sellMediaProgress}%...`
                  : tx(lang, 'Publier ce produit maintenant', 'Bimisa eloko sikoyo', 'Publish this product now', 'Chapisha bidhaa hii sasa')}
            </button>
          </form>
        </div>
      )}

      {/* Bandeau Moyens de paiement acceptés en bas du Marché */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <PaymentMethodsPanel includeCash compact />
      </section>
    </div>
  );
};
