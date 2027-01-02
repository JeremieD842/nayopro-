import React, { useCallback, useEffect, useState } from 'react';
import { useCurrency } from '../lib/currency.tsx';
import { useLanguage } from '../lib/i18n.tsx';
import {
  Search,
  Globe,
  ShieldCheck,
  Star,
  Package,
  Truck,
  Wallet,
  AlertTriangle,
  Plus,
  Trash2,
  PauseCircle,
  PlayCircle,
  CheckCircle2,
  MessageCircle,
  X,
  Upload,
  Pencil,
  UserPlus,
  Languages,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type {
  CommerceDispute,
  CommerceOrder,
  CommerceOrderStatus,
  CommerceProduct,
  UserAccount,
} from '../types.ts';

type HubTab = 'catalog' | 'signup' | 'sell' | 'orders' | 'delivery';
type HubLang = 'fr' | 'en' | 'ln' | 'tr';
type HubCurrency = 'USD' | 'CDF' | 'EUR' | 'TRY';
type RoleCard = 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'EXPERT';

const ROLE_CARDS: Array<{
  id: RoleCard;
  bg: string;
  title: Record<HubLang, string>;
  desc: Record<HubLang, string>;
}> = [
  {
    id: 'VENDEUR',
    bg: '#0A8CA6',
    title: { fr: 'Vendeur', en: 'Seller', ln: 'Moteki', tr: 'Satıcı' },
    desc: {
      fr: 'Vends tes produits partout dans le monde avec protection Escrow.',
      en: 'Sell your products worldwide with Escrow protection.',
      ln: 'Teka biloko na yo bipai nyonso na libateli ya Escrow.',
      tr: 'Ürünlerini Escrow korumasıyla dünyaya sat.',
    },
  },
  {
    id: 'FOURNISSEUR',
    bg: '#1A1A1A',
    title: { fr: 'Fournisseur', en: 'Supplier', ln: 'Fournisseur', tr: 'Tedarikçi' },
    desc: {
      fr: 'Fournis aux vendeurs et entreprises en gros en toute sécurité.',
      en: 'Supply sellers and companies wholesale in total safety.',
      ln: 'Pesa biloko ya en-gros na bateki mpe ba entreprises na kimya.',
      tr: 'Satıcılara ve şirketlere güvenle toptan tedarik sağla.',
    },
  },
  {
    id: 'ENTREPRISE',
    bg: '#0A8CA6',
    title: { fr: 'Entreprise', en: 'Company', ln: 'Entreprise', tr: 'Şirket' },
    desc: {
      fr: 'Vends et achète en grand volume avec suivi international.',
      en: 'Buy and sell in bulk with international tracking.',
      ln: 'Somba mpe teka mingi na bolandeli ya mokili mobimba.',
      tr: 'Uluslararası takiple büyük hacimde alım satım yap.',
    },
  },
  {
    id: 'EXPERT',
    bg: '#1A1A1A',
    title: { fr: 'Expert', en: 'Expert', ln: 'Expert', tr: 'Uzman' },
    desc: {
      fr: 'Aide les autres à vendre, acheter, importer et livrer.',
      en: 'Help others sell, buy, import and deliver.',
      ln: 'Salisa basusu koteka, kosomba, koya na biloko mpe komema yango.',
      tr: 'Diğerlerine satma, alma, ithalat ve teslimatta yardımcı ol.',
    },
  },
];

const UI_COPY: Record<
  HubLang,
  {
    title: string;
    subtitle: string;
    tabCatalog: string;
    tabSignup: string;
    tabSell: string;
    tabOrders: string;
    tabDelivery: string;
    buyNow: string;
    talkSeller: string;
    receivedBtn: string;
    escrowTag: string;
    verifiedBadge: string;
    topSeller: string;
    searchPlaceholder: string;
    noProducts: string;
  }
> = {
  fr: {
    title: 'Commerce Mondial & Paiement Sécurisé',
    subtitle: 'Achetez et vendez partout dans le monde • Protection Escrow 80% / 20%',
    tabCatalog: 'Catalogue',
    tabSignup: "S'inscrire / Vérifier",
    tabSell: 'Vendre un produit',
    tabOrders: 'Mes commandes & ventes',
    tabDelivery: 'Livraison',
    buyNow: 'Acheter maintenant',
    talkSeller: 'Parler au vendeur',
    receivedBtn: "J'ai reçu, je suis satisfait",
    escrowTag: 'Argent bloqué jusqu’à réception',
    verifiedBadge: 'Vérifié',
    topSeller: 'Top Vendeur',
    searchPlaceholder: 'Cherche un produit, un vendeur, un pays...',
    noProducts: 'Aucun produit en ligne pour ce filtre. Revenez bientôt ou publiez le vôtre !',
  },
  en: {
    title: 'Global Commerce & Escrow Protection',
    subtitle: 'Buy and sell worldwide • Protected 80% / 20% Escrow',
    tabCatalog: 'Catalog',
    tabSignup: 'Sign up / Verify',
    tabSell: 'Sell a product',
    tabOrders: 'Orders & Sales',
    tabDelivery: 'Delivery',
    buyNow: 'Buy now',
    talkSeller: 'Contact seller',
    receivedBtn: 'Received, I am satisfied',
    escrowTag: 'Funds held safely until delivery',
    verifiedBadge: 'Verified',
    topSeller: 'Top Seller',
    searchPlaceholder: 'Search product, seller, country...',
    noProducts: 'No products match this filter yet.',
  },
  ln: {
    title: 'Zando ya Mokili Mobimba na Garantie',
    subtitle: 'Somba mpe teka bipai nyonso • Mbongo ebatelami 80% / 20%',
    tabCatalog: 'Biloko',
    tabSignup: 'Komikomisa / Vérifier',
    tabSell: 'Teka eloko',
    tabOrders: 'Komande & Koteka',
    tabDelivery: 'Livraison',
    buyNow: 'Somba sikoyo',
    talkSeller: 'Solola na moteki',
    receivedBtn: 'Nazwi, nasepeli',
    escrowTag: 'Mbongo ebatelami kino okozwa',
    verifiedBadge: 'Ekomami solo',
    topSeller: 'Moteki Malamu',
    searchPlaceholder: 'Luka eloko, moteki, mboka...',
    noProducts: 'Eloko moko te sikoyo.',
  },
  tr: {
    title: 'Küresel Ticaret & Güvenli Ödeme',
    subtitle: 'Dünya çapında alım satım • %80 / %20 Escrow Koruması',
    tabCatalog: 'Katalog',
    tabSignup: 'Kayıt / Doğrula',
    tabSell: 'Ürün Sat',
    tabOrders: 'Siparişler & Satışlar',
    tabDelivery: 'Teslimat',
    buyNow: 'Şimdi satın al',
    talkSeller: 'Satıcıyla konuş',
    receivedBtn: 'Teslim aldım, memnunum',
    escrowTag: 'Teslimata kadar güvenli blokaj',
    verifiedBadge: 'Doğrulanmış',
    topSeller: 'En İyi Satıcı',
    searchPlaceholder: 'Ürün, satıcı, ülke ara...',
    noProducts: 'Bu filtrede ürün bulunamadı.',
  },
};

const ORDER_STATUS_LABEL: Record<CommerceOrderStatus, string> = {
  EN_ATTENTE_PAIEMENT: 'En attente de paiement',
  PAYE: 'Payé',
  EN_PREPARATION: 'En préparation',
  ENVOYE: 'Envoyé',
  EN_TRANSIT: 'En transit',
  ARRIVE_KINSHASA: 'Arrivé à Kinshasa',
  LIVRE: 'Livré',
  RECU: 'Reçu',
  PROBLEME: 'Problème',
  REMBOURSE: 'Remboursé',
};

const CURRENCY_SYMBOL: Record<HubCurrency, string> = {
  USD: '$',
  CDF: 'CDF',
  EUR: '€',
  TRY: '₺',
};

const CATEGORIES = ['Général', 'Électronique', 'Textile & Mode', 'Matériaux', 'Machines', 'Cosmétique', 'Agroalimentaire'];

interface GlobalCommerceHubProps {
  currentUser: UserAccount | null;
  onOpenAuth?: () => void;
  onOpenExperts?: () => void;
}

export const GlobalCommerceHub: React.FC<GlobalCommerceHubProps> = ({
  currentUser,
  onOpenAuth,
  onOpenExperts,
}) => {
  const { lang: siteLang } = useLanguage();
  const [tab, setTab] = useState<HubTab>('catalog');
  const [lang, setLang] = useState<HubLang>(() => (siteLang === 'en' ? 'en' : siteLang === 'ln' ? 'ln' : 'fr'));
  useEffect(() => {
    if (siteLang === 'en' || siteLang === 'ln' || siteLang === 'fr') {
      setLang(siteLang as HubLang);
    }
  }, [siteLang]);
  const [currency, setCurrency] = useState<HubCurrency>('USD');
  const { rates: liveAdminRates } = useCurrency();
  const [rates, setRates] = useState<Record<string, number>>(() => ({
    USD: 1,
    CDF: liveAdminRates.usdToCdf,
    EUR: Number((liveAdminRates.usdToCdf / (liveAdminRates.eurToCdf || 2650)).toFixed(4)),
    TRY: 34.5,
  }));
  useEffect(() => {
    setRates((prev) => ({
      ...prev,
      USD: 1,
      CDF: liveAdminRates.usdToCdf,
      EUR: Number((liveAdminRates.usdToCdf / (liveAdminRates.eurToCdf || 2650)).toFixed(4)),
    }));
  }, [liveAdminRates.usdToCdf, liveAdminRates.eurToCdf]);

  // Catalog state
  const [products, setProducts] = useState<Array<CommerceProduct & { isTopSeller?: boolean }>>([]);
  const [searchQ, setSearchQ] = useState('');
  const [filterCountry, setFilterCountry] = useState('all');
  const [filterCategory, setFilterCategory] = useState('all');
  const [maxPriceFilter, setMaxPriceFilter] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Prompt 1 : Signup 4 cards + Email OTP + KYC state
  const [signupRole, setSignupRole] = useState<RoleCard>('VENDEUR');
  const [signupStep, setSignupStep] = useState<'form' | 'otp'>('form');
  const [signupForm, setSignupForm] = useState({
    name: '',
    email: '',
    phone: '',
    country: 'RDC',
    city: 'Kinshasa',
    password: '',
    confirmPassword: '',
    conditionsAccepted: false,
  });
  const [otpInput, setOtpInput] = useState('');
  const [kycStatus, setKycStatus] = useState<{
    verified: boolean;
    kyc: { status: 'EN_COURS' | 'VALIDE' | 'REFUSE'; address: string; adminNote?: string } | null;
  }>({ verified: false, kyc: null });
  const [kycForm, setKycForm] = useState({
    address: '',
    idRectoDataUrl: '',
    selfieWithIdDataUrl: '',
  });

  // Selected product modal
  const [selectedProduct, setSelectedProduct] = useState<(CommerceProduct & { isTopSeller?: boolean }) | null>(null);
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);
  const [translatedDesc, setTranslatedDesc] = useState<{ name: string; description: string } | null>(null);
  const [buyQty, setBuyQty] = useState(1);
  const [shippingAddress, setShippingAddress] = useState('');

  // Edit product modal (Prompt 2)
  const [editingProd, setEditingProd] = useState<CommerceProduct | null>(null);

  // Seller state
  const [myProducts, setMyProducts] = useState<CommerceProduct[]>([]);
  const [sellerInfo, setSellerInfo] = useState<{
    sellerRating: number;
    canPublish: boolean;
    verified: boolean;
    blockedLowRating: boolean;
    disputeLosses: number;
  }>({ sellerRating: 5, canPublish: false, verified: false, blockedLowRating: false, disputeLosses: 0 });
  const [newProd, setNewProd] = useState({
    name: '',
    description: '',
    category: 'Général',
    priceUsd: '',
    stock: '1',
    country: currentUser?.country || 'RDC',
    city: currentUser?.commune || 'Kinshasa',
    weightKg: '1',
    deliveryDelay: '5 à 10 jours',
    photos: [] as string[],
  });
  const [photoUrlInput, setPhotoUrlInput] = useState('');

  // Orders & wallet state
  const [purchases, setPurchases] = useState<Array<CommerceOrder & { overdue48h?: boolean }>>([]);
  const [sales, setSales] = useState<Array<CommerceOrder & { overdue48h?: boolean }>>([]);
  const [disputes, setDisputes] = useState<CommerceDispute[]>([]);
  const [wallet, setWallet] = useState({ balanceUsd: 0, pendingWithdrawUsd: 0, totalEarnedUsd: 0, salesCount: 0 });
  const [withdrawAmount, setWithdrawAmount] = useState('');

  // Ship modal
  const [shipOrderId, setShipOrderId] = useState<string | null>(null);
  const [shipCarrier, setShipCarrier] = useState('DHL');
  const [shipTracking, setShipTracking] = useState('');
  const [shipDate, setShipDate] = useState(() => new Date().toISOString().slice(0, 10));

  // Dispute modal
  const [disputeOrderId, setDisputeOrderId] = useState<string | null>(null);
  const [disputeReason, setDisputeReason] = useState<CommerceDispute['reason']>('COLIS_NON_RECU');
  const [disputeExplanation, setDisputeExplanation] = useState('');
  const [disputePhoto, setDisputePhoto] = useState<string | undefined>(undefined);

  // Review modal
  const [reviewOrderId, setReviewOrderId] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Delivery partners
  const [partners, setPartners] = useState<
    Array<{ id: string; name: string; coverage: string; delay: string; type: string; badge: string }>
  >([]);

  const t = UI_COPY[lang];

  const formatMoney = (usd: number, targetCurrency: HubCurrency = currency) => {
    const rate = rates[targetCurrency] || 1;
    const val = usd * rate;
    if (targetCurrency === 'CDF') return `${Math.round(val).toLocaleString('fr-FR')} CDF`;
    return `${val.toFixed(2)} ${CURRENCY_SYMBOL[targetCurrency]}`;
  };

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.commerceCatalog({
        q: searchQ || undefined,
        country: filterCountry !== 'all' ? filterCountry : undefined,
        category: filterCategory !== 'all' ? filterCategory : undefined,
        verifiedOnly: verifiedOnly || undefined,
        maxPrice: Number(maxPriceFilter) > 0 ? Number(maxPriceFilter) : undefined,
      });
      setProducts(res.products || []);
      if (res.ratesFromUsd) setRates(res.ratesFromUsd);
    } catch {
      // keep silent
    } finally {
      setLoading(false);
    }
  }, [searchQ, filterCountry, filterCategory, verifiedOnly, maxPriceFilter]);

  const loadMyProducts = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await api.commerceMyProducts();
      setMyProducts(res.products || []);
      setSellerInfo({
        sellerRating: res.sellerRating,
        canPublish: res.canPublish,
        verified: res.verified,
        blockedLowRating: res.blockedLowRating,
        disputeLosses: res.disputeLosses,
      });
    } catch {
      // ignore
    }
  }, [currentUser]);

  const loadMyKyc = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await api.commerceMyKyc();
      setKycStatus({ verified: res.verified, kyc: res.kyc });
    } catch {
      // ignore
    }
  }, [currentUser]);

  const loadOrders = useCallback(async () => {
    if (!currentUser) return;
    try {
      const res = await api.commerceMyOrders();
      setPurchases(res.purchases || []);
      setSales(res.sales || []);
      setWallet(res.wallet || { balanceUsd: 0, pendingWithdrawUsd: 0, totalEarnedUsd: 0, salesCount: 0 });
      setDisputes(res.disputes || []);
    } catch {
      // ignore
    }
  }, [currentUser]);

  const loadPartners = useCallback(async () => {
    try {
      const res = await api.commerceDeliveryPartners();
      setPartners(res.partners || []);
      if (res.ratesFromUsd) setRates(res.ratesFromUsd);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void loadCatalog();
    void loadPartners();
  }, [loadCatalog, loadPartners]);

  useEffect(() => {
    if (tab === 'sell') void loadMyProducts();
    if (tab === 'orders') void loadOrders();
    if (tab === 'signup') void loadMyKyc();
  }, [tab, loadMyProducts, loadOrders, loadMyKyc]);

  const showNotice = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 6500);
  };

  const readFileAsDataUrl = (file: File, onLoad: (url: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onLoad(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handlePhotoUpload = (file: File) => {
    if (newProd.photos.length >= 5) {
      showNotice('err', 'Maximum 5 photos par produit.');
      return;
    }
    readFileAsDataUrl(file, (url) => {
      setNewProd((prev) => ({ ...prev, photos: [...prev.photos, url].slice(0, 5) }));
    });
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.commerceRegister({
        roleCategory: signupRole,
        ...signupForm,
      });
      showNotice('ok', res.message);
      setSignupStep('otp');
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur inscription.');
    }
  };

  const handleVerifyEmailCode = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.commerceVerifyEmail({
        email: signupForm.email,
        code: otpInput,
      });
      showNotice('ok', res.message);
      setOtpInput('');
      setSignupStep('form');
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Code incorrect.');
    }
  };

  const handleSubmitKyc = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.commerceSubmitKyc(kycForm);
      showNotice('ok', res.message);
      await loadMyKyc();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur envoi KYC.');
    }
  };

  const handleTranslateSelected = async () => {
    if (!selectedProduct) return;
    try {
      const [nRes, dRes] = await Promise.all([
        api.commerceTranslate(selectedProduct.name, lang),
        api.commerceTranslate(selectedProduct.description, lang),
      ]);
      setTranslatedDesc({ name: nRes.translated, description: dRes.translated });
    } catch {
      showNotice('err', 'Traduction indisponible.');
    }
  };

  const handleCreateProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.commerceCreateProduct({
        name: newProd.name,
        description: newProd.description,
        category: newProd.category,
        priceUsd: Number(newProd.priceUsd),
        stock: Number(newProd.stock),
        country: newProd.country,
        city: newProd.city,
        weightKg: Number(newProd.weightKg),
        deliveryDelay: newProd.deliveryDelay,
        photos: newProd.photos,
      });
      showNotice('ok', res.message || 'Produit envoyé.');
      setNewProd({ ...newProd, name: '', description: '', priceUsd: '', stock: '1', photos: [] });
      await loadMyProducts();
      await loadCatalog();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur publication.');
    }
  };

  const handleSaveEditProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProd) return;
    try {
      await api.commerceUpdateProduct(editingProd.id, {
        name: editingProd.name,
        description: editingProd.description,
        priceUsd: editingProd.priceUsd,
        stock: editingProd.stock,
      });
      showNotice('ok', 'Produit mis à jour !');
      setEditingProd(null);
      await loadMyProducts();
      await loadCatalog();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur modification.');
    }
  };

  const handleBuy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onOpenAuth?.();
      return;
    }
    if (!selectedProduct) return;
    try {
      const res = await api.commerceCreateOrder({
        productId: selectedProduct.id,
        quantity: buyQty,
        shippingAddress,
      });
      showNotice('ok', res.message);
      setSelectedProduct(null);
      setTranslatedDesc(null);
      setShippingAddress('');
      setBuyQty(1);
      setTab('orders');
      await loadOrders();
      await loadCatalog();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur commande.');
    }
  };

  const handleShip = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shipOrderId) return;
    try {
      await api.commerceShipOrder(shipOrderId, {
        carrier: shipCarrier,
        trackingNumber: shipTracking,
        shippedAt: shipDate ? new Date(shipDate).toISOString() : undefined,
      });
      showNotice('ok', 'Commande marquée ENVOYÉE avec numéro de suivi !');
      setShipOrderId(null);
      setShipTracking('');
      await loadOrders();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur expédition.');
    }
  };

  const handleConfirmReceipt = async (orderId: string) => {
    try {
      const res = await api.commerceConfirmReceipt(orderId);
      showNotice('ok', res.message);
      setReviewOrderId(orderId);
      await loadOrders();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur confirmation.');
    }
  };

  const handleDisputeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeOrderId) return;
    try {
      const res = await api.commerceOpenDispute(disputeOrderId, {
        reason: disputeReason,
        explanation: disputeExplanation,
        photoDataUrl: disputePhoto,
      });
      showNotice('ok', res.message);
      setDisputeOrderId(null);
      setDisputeExplanation('');
      setDisputePhoto(undefined);
      await loadOrders();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur litige.');
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrderId) return;
    try {
      await api.commerceReviewOrder(reviewOrderId, {
        rating: reviewRating,
        comment: reviewComment,
      });
      showNotice('ok', 'Merci pour ta note !');
      setReviewOrderId(null);
      setReviewComment('');
      setReviewRating(5);
      await loadOrders();
      await loadCatalog();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur notation.');
    }
  };

  const handleWithdraw = async () => {
    const amt = Number(withdrawAmount);
    if (!Number.isFinite(amt) || amt <= 0) return;
    try {
      const res = await api.commerceWithdrawWallet(amt);
      showNotice('ok', res.message);
      setWithdrawAmount('');
      await loadOrders();
    } catch (err: unknown) {
      showNotice('err', (err as Error)?.message || 'Erreur retrait.');
    }
  };

  const openProductModal = (p: CommerceProduct & { isTopSeller?: boolean }) => {
    setSelectedProduct(p);
    setActivePhotoIdx(0);
    setTranslatedDesc(null);
  };

  return (
    <section className="rounded-3xl bg-white border border-slate-200 shadow-lg overflow-hidden">
      {/* En-tête officiel NAYO.PRO */}
      <div
        className="p-4 sm:p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ background: 'linear-gradient(135deg, #0A8CA6 0%, #0A6F85 50%, #1A1A1A 100%)' }}
      >
        <div>
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5" />
            <h2 className="text-lg sm:text-xl font-black tracking-tight">{t.title}</h2>
          </div>
          <p className="text-xs sm:text-sm text-cyan-50/95 mt-0.5">{t.subtitle}</p>
        </div>

        {/* Sélecteurs Langue + Devise (P10) */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as HubLang)}
            className="bg-white/15 border border-white/30 text-white text-xs font-bold rounded-xl px-2.5 py-1.5 outline-none"
            aria-label="Langue"
          >
            <option value="fr" className="text-slate-900">FR Français</option>
            <option value="en" className="text-slate-900">EN English</option>
            <option value="ln" className="text-slate-900">LN Lingala</option>
            <option value="tr" className="text-slate-900">TR Türkçe</option>
          </select>
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as HubCurrency)}
            className="bg-white/15 border border-white/30 text-white text-xs font-bold rounded-xl px-2.5 py-1.5 outline-none"
            aria-label="Devise"
          >
            <option value="USD" className="text-slate-900">$ USD</option>
            <option value="CDF" className="text-slate-900">CDF Franc</option>
            <option value="EUR" className="text-slate-900">€ EUR</option>
            <option value="TRY" className="text-slate-900">₺ TRY</option>
          </select>
        </div>
      </div>

      {/* Onglets */}
      <div className="flex gap-1.5 p-2.5 bg-slate-100 border-b border-slate-200 overflow-x-auto">
        {(
          [
            { id: 'catalog', label: t.tabCatalog, icon: Search },
            { id: 'signup', label: t.tabSignup, icon: UserPlus },
            { id: 'sell', label: t.tabSell, icon: Plus },
            { id: 'orders', label: t.tabOrders, icon: Package },
            { id: 'delivery', label: t.tabDelivery, icon: Truck },
          ] as Array<{ id: HubTab; label: string; icon: React.ElementType }>
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                active ? 'text-white shadow' : 'bg-white text-[#1A1A1A] border border-slate-200 hover:bg-slate-50'
              }`}
              style={active ? { backgroundColor: '#0A8CA6' } : undefined}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`mx-4 mt-3 px-3.5 py-2.5 rounded-xl text-xs font-bold border ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="p-4 sm:p-5">
        {/* ONGLET 1 : CATALOGUE (P3 & P10) */}
        {tab === 'catalog' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2">
              <div className="sm:col-span-2 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm text-[#1A1A1A]"
                />
              </div>
              <select
                value={filterCategory}
                onChange={(e) => setFilterCategory(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm text-[#1A1A1A] bg-white"
              >
                <option value="all">Toutes catégories</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={filterCountry}
                onChange={(e) => setFilterCountry(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm text-[#1A1A1A] bg-white"
              >
                <option value="all">Tous pays</option>
                <option value="RDC">RDC</option>
                <option value="Turquie">Turquie</option>
                <option value="Chine">Chine</option>
                <option value="France">France</option>
                <option value="Belgique">Belgique</option>
              </select>
              <input
                type="number"
                min="1"
                value={maxPriceFilter}
                onChange={(e) => setMaxPriceFilter(e.target.value)}
                placeholder="Prix max ($)"
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm text-[#1A1A1A] bg-white"
              />
            </div>

            <div className="flex items-center justify-between flex-wrap gap-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={verifiedOnly}
                  onChange={(e) => setVerifiedOnly(e.target.checked)}
                  className="accent-[#0A8CA6]"
                />
                <ShieldCheck className="w-4 h-4 text-[#0A8CA6]" />
                Vendeur Vérifié seulement
              </label>
              <span className="text-[11px] font-semibold text-slate-500">
                {products.length} produit(s) protégés par Escrow 80/20
              </span>
            </div>

            {loading ? (
              <div className="py-10 text-center text-sm text-slate-500">Chargement du catalogue mondial...</div>
            ) : products.length === 0 ? (
              <div className="py-10 text-center rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-sm text-slate-600">
                {t.noProducts}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {products.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col"
                  >
                    <div className="relative h-44 bg-slate-100 cursor-pointer" onClick={() => openProductModal(p)}>
                      <img
                        src={p.photos[0] || '/icon-512.png'}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                      {p.isTopSeller && (
                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-400 text-[#1A1A1A] shadow">
                          ★ {t.topSeller}
                        </span>
                      )}
                      {p.sellerVerified && (
                        <span
                          className="absolute top-2 right-2 px-2 py-0.5 rounded-full text-[10px] font-bold text-white flex items-center gap-1"
                          style={{ backgroundColor: '#0A8CA6' }}
                        >
                          <ShieldCheck className="w-3 h-3" /> {t.verifiedBadge}
                        </span>
                      )}
                    </div>
                    <div className="p-3.5 flex-1 flex flex-col gap-1.5">
                      <h3 className="font-bold text-sm text-[#1A1A1A] line-clamp-1">{p.name}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2">{p.description}</p>
                      <div className="flex items-start justify-between mt-auto pt-2 gap-2">
                        <div>
                          <div className="font-black text-base leading-none" style={{ color: '#0A8CA6' }}>
                            {formatMoney(p.priceUsd, 'USD')}
                          </div>
                          {currency !== 'USD' && (
                            <div className="text-[11px] font-semibold text-slate-500 mt-0.5">
                              ≈ {formatMoney(p.priceUsd, currency)}
                            </div>
                          )}
                        </div>
                        <span className="text-[11px] font-bold text-amber-600 flex items-center gap-0.5">
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                          {p.sellerRating.toFixed(1)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 flex items-center justify-between">
                        <span>{p.country} • {p.city}</span>
                        <span>Stock: {p.stock}</span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => openProductModal(p)}
                          className="px-2.5 py-2 rounded-xl text-[11px] font-bold text-white cursor-pointer"
                          style={{ backgroundColor: '#0A8CA6' }}
                        >
                          {t.buyNow}
                        </button>
                        <button
                          type="button"
                          onClick={() => openProductModal(p)}
                          className="px-2.5 py-2 rounded-xl text-[11px] font-bold text-white flex items-center justify-center gap-1 cursor-pointer"
                          style={{ backgroundColor: '#1A1A1A' }}
                        >
                          <MessageCircle className="w-3 h-3" />
                          {t.talkSeller}
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 2 : S'INSCRIRE 4 CARTES + VÉRIFICATION EMAIL 6 CHIFFRES + KYC (PROMPT 1) */}
        {tab === 'signup' && (
          <div className="space-y-6">
            {!currentUser ? (
              signupStep === 'form' ? (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-black text-base text-[#1A1A1A]">
                      {lang === 'en'
                        ? 'Choose your NAYO.PRO profile'
                        : lang === 'ln'
                          ? 'Pona profil na yo NAYO.PRO'
                          : lang === 'tr'
                            ? 'NAYO.PRO profilini seç'
                            : 'Choisis ton profil NAYO.PRO'}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {lang === 'en'
                        ? '1 Email = 1 account • 1 phone = 1 account • Password 8+ chars & 1 digit'
                        : lang === 'ln'
                          ? 'Email 1 = compte 1 • Téléphone 1 = compte 1 • Mot de passe 8+ na chiffre 1'
                          : lang === 'tr'
                            ? '1 E-posta = 1 hesap • 1 telefon = 1 hesap • Şifre 8+ karakter & 1 rakam'
                            : '1 Email = 1 compte • 1 téléphone = 1 compte • Mot de passe 8+ caractères & 1 chiffre'}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {ROLE_CARDS.map((card) => {
                      const active = signupRole === card.id;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setSignupRole(card.id)}
                          className={`p-3.5 rounded-2xl text-left text-white transition-all cursor-pointer ${
                            active ? 'ring-4 ring-cyan-300 scale-[1.02]' : 'opacity-85 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: card.bg }}
                        >
                          <div className="font-black text-sm">{card.title[lang] || card.title.fr}</div>
                          <div className="text-[11px] text-white/90 mt-1 leading-snug">{card.desc[lang] || card.desc.fr}</div>
                        </button>
                      );
                    })}
                  </div>

                  <form onSubmit={handleSignupSubmit} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        required
                        value={signupForm.name}
                        onChange={(e) => setSignupForm({ ...signupForm, name: e.target.value })}
                        placeholder={lang === 'en' ? 'Full name' : lang === 'ln' ? 'Kombo mobimba' : lang === 'tr' ? 'Ad soyad' : 'Nom complet'}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <input
                        required
                        type="email"
                        value={signupForm.email}
                        onChange={(e) => setSignupForm({ ...signupForm, email: e.target.value })}
                        placeholder="Email"
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <input
                        required
                        value={signupForm.phone}
                        onChange={(e) => setSignupForm({ ...signupForm, phone: e.target.value })}
                        placeholder={lang === 'en' ? 'WhatsApp Phone (+243... / +90...)' : 'Téléphone WhatsApp (+243... / +90...)'}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <input
                        required
                        value={signupForm.country}
                        onChange={(e) => setSignupForm({ ...signupForm, country: e.target.value })}
                        placeholder={lang === 'en' ? 'Country (e.g., DRC, Turkey)' : lang === 'tr' ? 'Ülke (ör: KDC, Türkiye)' : 'Pays (ex: RDC, Turquie)'}
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <input
                        required
                        value={signupForm.city}
                        onChange={(e) => setSignupForm({ ...signupForm, city: e.target.value })}
                        placeholder="Ville (ex: Kinshasa, Istanbul)"
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <input
                        required
                        type="password"
                        minLength={8}
                        value={signupForm.password}
                        onChange={(e) => setSignupForm({ ...signupForm, password: e.target.value })}
                        placeholder="Mot de passe (8+ caract. et 1 chiffre)"
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                      />
                      <input
                        required
                        type="password"
                        minLength={8}
                        value={signupForm.confirmPassword}
                        onChange={(e) => setSignupForm({ ...signupForm, confirmPassword: e.target.value })}
                        placeholder="Confirmer le mot de passe"
                        className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white sm:col-span-2"
                      />
                    </div>
                    <label className="flex items-center gap-2 text-xs font-bold text-[#1A1A1A] cursor-pointer">
                      <input
                        required
                        type="checkbox"
                        checked={signupForm.conditionsAccepted}
                        onChange={(e) => setSignupForm({ ...signupForm, conditionsAccepted: e.target.checked })}
                        className="accent-[#0A8CA6]"
                      />
                      J&apos;ai lu et j&apos;accepte les Conditions d&apos;utilisation NAYO.PRO
                    </label>
                    <button
                      type="submit"
                      className="w-full sm:w-auto px-6 py-2.5 rounded-xl text-sm font-black text-white shadow cursor-pointer"
                      style={{ backgroundColor: '#0A8CA6' }}
                    >
                      Créer mon compte ({signupRole})
                    </button>
                  </form>
                </div>
              ) : (
                <form onSubmit={handleVerifyEmailCode} className="max-w-md mx-auto bg-slate-50 border border-slate-200 rounded-2xl p-5 space-y-3 text-center">
                  <h3 className="font-black text-lg text-[#1A1A1A]">Entre ton code</h3>
                  <p className="text-xs text-slate-600">
                    Code à 6 chiffres envoyé par <strong>Email uniquement</strong> à <strong>{signupForm.email}</strong> (valable 10 minutes).
                    Aucun code n&apos;est affiché à l&apos;écran. Faux 3 fois = bloqué 10 minutes.
                  </p>
                  <input
                    required
                    maxLength={6}
                    value={otpInput}
                    onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ''))}
                    placeholder="000000"
                    className="w-full text-center tracking-[0.45em] font-black text-2xl px-4 py-3 rounded-xl border border-slate-300 bg-white"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSignupStep('form')}
                      className="flex-1 py-2.5 rounded-xl bg-slate-200 text-xs font-bold cursor-pointer"
                    >
                      Retour
                    </button>
                    <button
                      type="submit"
                      className="flex-1 py-2.5 rounded-xl text-white text-xs font-black cursor-pointer"
                      style={{ backgroundColor: '#0A8CA6' }}
                    >
                      Valider le code
                    </button>
                  </div>
                </form>
              )
            ) : (
              /* KYC IDENTITÉ POUR COMPTE CONNECTÉ */
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex items-center justify-between flex-wrap gap-2">
                  <div>
                    <h3 className="font-black text-sm text-[#1A1A1A]">Vérification d&apos;identité (Badge Bleu)</h3>
                    <p className="text-xs text-slate-600">Photo pièce recto + Selfie avec pièce + Adresse</p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-black ${
                      kycStatus.verified
                        ? 'bg-[#0A8CA6] text-white'
                        : kycStatus.kyc?.status === 'EN_COURS'
                          ? 'bg-amber-100 text-amber-900'
                          : kycStatus.kyc?.status === 'REFUSE'
                            ? 'bg-red-100 text-red-800'
                            : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {kycStatus.verified
                      ? 'Vérifié badge bleu'
                      : kycStatus.kyc?.status === 'EN_COURS'
                        ? 'En cours'
                        : kycStatus.kyc?.status === 'REFUSE'
                          ? 'Refusé'
                          : 'Non soumis'}
                  </span>
                </div>

                {!kycStatus.verified && (
                  <form onSubmit={handleSubmitKyc} className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3">
                    <input
                      required
                      value={kycForm.address}
                      onChange={(e) => setKycForm({ ...kycForm, address: e.target.value })}
                      placeholder="Adresse complète (Pays, ville, quartier, rue)"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <label className="p-3 rounded-xl border border-dashed border-slate-300 bg-white cursor-pointer">
                        <div className="font-bold text-[#1A1A1A] mb-1">1. Photo pièce recto *</div>
                        <input
                          type="file"
                          accept="image/*"
                          required={!kycForm.idRectoDataUrl}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) readFileAsDataUrl(f, (url) => setKycForm((prev) => ({ ...prev, idRectoDataUrl: url })));
                          }}
                        />
                        {kycForm.idRectoDataUrl && <div className="text-emerald-700 font-bold mt-1">✓ Pièce chargée</div>}
                      </label>
                      <label className="p-3 rounded-xl border border-dashed border-slate-300 bg-white cursor-pointer">
                        <div className="font-bold text-[#1A1A1A] mb-1">2. Selfie avec pièce *</div>
                        <input
                          type="file"
                          accept="image/*"
                          required={!kycForm.selfieWithIdDataUrl}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) readFileAsDataUrl(f, (url) => setKycForm((prev) => ({ ...prev, selfieWithIdDataUrl: url })));
                          }}
                        />
                        {kycForm.selfieWithIdDataUrl && <div className="text-emerald-700 font-bold mt-1">✓ Selfie chargé</div>}
                      </label>
                    </div>
                    <button
                      type="submit"
                      className="px-5 py-2.5 rounded-xl text-sm font-black text-white cursor-pointer"
                      style={{ backgroundColor: '#0A8CA6' }}
                    >
                      Envoyer pour vérification
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 3 : VENDRE UN PRODUIT (PROMPT 2) */}
        {tab === 'sell' && (
          <div className="space-y-5">
            {!currentUser ? (
              <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
                <p className="text-sm font-bold text-[#1A1A1A]">Connecte-toi pour vendre tes produits partout dans le monde.</p>
                <div className="flex justify-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setTab('signup')}
                    className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                    style={{ backgroundColor: '#0A8CA6' }}
                  >
                    S&apos;inscrire
                  </button>
                  {onOpenAuth && (
                    <button
                      type="button"
                      onClick={onOpenAuth}
                      className="px-4 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                      style={{ backgroundColor: '#1A1A1A' }}
                    >
                      Se connecter
                    </button>
                  )}
                </div>
              </div>
            ) : !sellerInfo.canPublish ? (
              <div className="p-5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 space-y-2">
                <div className="font-black text-sm flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  {!sellerInfo.verified
                    ? 'Vérifie ton compte pour publier'
                    : `Ta note moyenne (${sellerInfo.sellerRating}/5) est inférieure à 3 étoiles.`}
                </div>
                <p className="text-xs">
                  Seuls les comptes vérifiés (badge bleu) avec une note d&apos;au moins 3/5 peuvent publier sur Nayo Pro.
                </p>
                {!sellerInfo.verified && (
                  <button
                    type="button"
                    onClick={() => setTab('signup')}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
                    style={{ backgroundColor: '#0A8CA6' }}
                  >
                    Déposer ma pièce &amp; selfie
                  </button>
                )}
              </div>
            ) : (
              <form onSubmit={handleCreateProduct} className="space-y-3 bg-slate-50 p-4 rounded-2xl border border-slate-200">
                <h3 className="font-black text-sm text-[#1A1A1A]">Publier un nouveau produit (1 à 5 photos)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    required
                    value={newProd.name}
                    onChange={(e) => setNewProd({ ...newProd, name: e.target.value })}
                    placeholder="Nom du produit"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                  <select
                    value={newProd.category}
                    onChange={(e) => setNewProd({ ...newProd, category: e.target.value })}
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    required
                    type="number"
                    step="0.01"
                    min="1"
                    value={newProd.priceUsd}
                    onChange={(e) => setNewProd({ ...newProd, priceUsd: e.target.value })}
                    placeholder="Prix en $ USD"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                  <input
                    required
                    type="number"
                    min="1"
                    value={newProd.stock}
                    onChange={(e) => setNewProd({ ...newProd, stock: e.target.value })}
                    placeholder="Stock disponible"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                  <input
                    value={newProd.country}
                    onChange={(e) => setNewProd({ ...newProd, country: e.target.value })}
                    placeholder="Pays d'envoi (ex: Turquie, RDC)"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                  <input
                    value={newProd.city}
                    onChange={(e) => setNewProd({ ...newProd, city: e.target.value })}
                    placeholder="Ville (ex: Istanbul, Kinshasa)"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    value={newProd.weightKg}
                    onChange={(e) => setNewProd({ ...newProd, weightKg: e.target.value })}
                    placeholder="Poids (kg)"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                  <input
                    value={newProd.deliveryDelay}
                    onChange={(e) => setNewProd({ ...newProd, deliveryDelay: e.target.value })}
                    placeholder="Délai livraison (ex: 5 à 10 jours)"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                  />
                </div>
                <textarea
                  required
                  rows={3}
                  value={newProd.description}
                  onChange={(e) => setNewProd({ ...newProd, description: e.target.value })}
                  placeholder="Description précise du produit..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
                />

                {/* Photos 1 à 5 */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#1A1A1A] text-white text-xs font-bold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Ajouter photo ({newProd.photos.length}/5)
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handlePhotoUpload(f);
                        }}
                      />
                    </label>
                    <input
                      value={photoUrlInput}
                      onChange={(e) => setPhotoUrlInput(e.target.value)}
                      placeholder="ou coller lien image https://..."
                      className="flex-1 min-w-[180px] px-3 py-1.5 rounded-xl border border-slate-300 text-xs bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!photoUrlInput.trim() || newProd.photos.length >= 5) return;
                        setNewProd((prev) => ({ ...prev, photos: [...prev.photos, photoUrlInput.trim()] }));
                        setPhotoUrlInput('');
                      }}
                      className="px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
                      style={{ backgroundColor: '#0A8CA6' }}
                    >
                      + URL
                    </button>
                  </div>
                  {newProd.photos.length > 0 && (
                    <div className="flex gap-2 flex-wrap">
                      {newProd.photos.map((src, i) => (
                        <div key={i} className="relative w-16 h-16 rounded-xl overflow-hidden border border-slate-300">
                          <img src={src} alt="" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() =>
                              setNewProd((prev) => ({ ...prev, photos: prev.photos.filter((_, idx) => idx !== i) }))
                            }
                            className="absolute top-0.5 right-0.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center text-[10px]"
                          >
                            ×
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl text-sm font-black text-white shadow cursor-pointer"
                  style={{ backgroundColor: '#0A8CA6' }}
                >
                  Publier
                </button>
              </form>
            )}

            {/* Mes produits : modifier, pause, supprimer */}
            {currentUser && myProducts.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-black text-sm text-[#1A1A1A]">Mes produits ({myProducts.length})</h4>
                {myProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 bg-white">
                    <div className="flex items-center gap-3 min-w-0">
                      <img src={p.photos[0] || '/icon-512.png'} alt="" className="w-12 h-12 rounded-lg object-cover shrink-0" />
                      <div className="min-w-0">
                        <div className="font-bold text-sm text-[#1A1A1A] truncate">{p.name}</div>
                        <div className="text-xs text-slate-500">
                          {formatMoney(p.priceUsd)} • Stock {p.stock} • Statut : <strong>{p.status}</strong>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEditingProd({ ...p })}
                        className="p-2 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-[#0A8CA6] cursor-pointer"
                        title="Modifier"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      {(p.status === 'ONLINE' || p.status === 'PAUSED') && (
                        <button
                          type="button"
                          onClick={async () => {
                            await api.commerceUpdateProduct(p.id, { status: p.status === 'ONLINE' ? 'PAUSED' : 'ONLINE' });
                            await loadMyProducts();
                            await loadCatalog();
                          }}
                          className="p-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                          title={p.status === 'ONLINE' ? 'Mettre en pause' : 'Réactiver'}
                        >
                          {p.status === 'ONLINE' ? <PauseCircle className="w-4 h-4" /> : <PlayCircle className="w-4 h-4" />}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={async () => {
                          await api.commerceDeleteProduct(p.id);
                          await loadMyProducts();
                          await loadCatalog();
                        }}
                        className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                        title="Supprimer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ONGLET 4 : MES COMMANDES & VENTES + PORTEFEUILLE (P4-P8) */}
        {tab === 'orders' && (
          <div className="space-y-5">
            {!currentUser ? (
              <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
                <p className="text-sm font-bold">Connecte-toi pour suivre tes commandes et tes ventes.</p>
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="px-5 py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer"
                    style={{ backgroundColor: '#0A8CA6' }}
                  >
                    Se connecter
                  </button>
                )}
              </div>
            ) : (
              <>
                {/* Portefeuille vendeur 80% */}
                <div className="p-4 rounded-2xl text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3" style={{ backgroundColor: '#1A1A1A' }}>
                  <div className="flex items-center gap-3">
                    <Wallet className="w-8 h-8 text-[#0A8CA6]" />
                    <div>
                      <div className="text-xs text-slate-300">Solde vendeur (80% net libéré)</div>
                      <div className="text-2xl font-black">{formatMoney(wallet.balanceUsd)}</div>
                      <div className="text-[11px] text-slate-400">
                        En attente retrait : {formatMoney(wallet.pendingWithdrawUsd)} • Total gagné : {formatMoney(wallet.totalEarnedUsd)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      value={withdrawAmount}
                      onChange={(e) => setWithdrawAmount(e.target.value)}
                      placeholder="Montant $"
                      className="w-28 px-3 py-2 rounded-xl text-sm text-[#1A1A1A] bg-white"
                    />
                    <button
                      type="button"
                      onClick={handleWithdraw}
                      className="px-3.5 py-2 rounded-xl text-xs font-bold text-white cursor-pointer"
                      style={{ backgroundColor: '#0A8CA6' }}
                    >
                      Retirer
                    </button>
                  </div>
                </div>

                {/* Mes commandes (Acheteur) */}
                <div className="space-y-2">
                  <h3 className="font-black text-sm text-[#1A1A1A]">Mes commandes (Achats : {purchases.length})</h3>
                  {purchases.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucune commande passée.</p>
                  ) : (
                    purchases.map((o) => (
                      <div key={o.id} className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <span className="font-black text-xs text-[#0A8CA6]">{o.orderNumber}</span>
                            <div className="font-bold text-sm text-[#1A1A1A]">{o.productName} × {o.quantity}</div>
                            <div className="text-xs text-slate-600">
                              Vendeur : <strong>{o.sellerName}</strong> • Total : <strong>{formatMoney(o.totalUsd)}</strong>{' '}
                              (80% vendeur: {formatMoney(o.sellerNetUsd)} · 20% Nayo Pro: {formatMoney(o.commissionUsd)})
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-white border border-slate-300">
                            {ORDER_STATUS_LABEL[o.status]}
                          </span>
                        </div>
                        {o.trackingNumber && (
                          <div className="text-xs text-slate-700 bg-white px-3 py-1.5 rounded-lg border border-slate-200">
                            🚚 Transporteur : <strong>{o.carrier}</strong> • N° suivi : <strong>{o.trackingNumber}</strong>
                          </div>
                        )}
                        <div className="flex gap-2 flex-wrap">
                          {o.escrowStatus === 'LOCKED' && o.status !== 'PROBLEME' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleConfirmReceipt(o.id)}
                                className="px-3 py-1.5 rounded-xl text-xs font-bold text-white flex items-center gap-1 cursor-pointer"
                                style={{ backgroundColor: '#0A8CA6' }}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {t.receivedBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => setDisputeOrderId(o.id)}
                                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-red-600 text-white cursor-pointer"
                              >
                                Problème
                              </button>
                            </>
                          )}
                          {o.status === 'RECU' && !o.reviewed && (
                            <button
                              type="button"
                              onClick={() => setReviewOrderId(o.id)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold bg-amber-400 text-[#1A1A1A] cursor-pointer"
                            >
                              ★ Noter le vendeur (1-5)
                            </button>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {/* Mes ventes (Vendeur) */}
                <div className="space-y-2">
                  <h3 className="font-black text-sm text-[#1A1A1A]">Mes ventes ({sales.length})</h3>
                  {sales.length === 0 ? (
                    <p className="text-xs text-slate-500">Aucune vente reçue pour le moment.</p>
                  ) : (
                    sales.map((o) => (
                      <div key={o.id} className="p-3.5 rounded-2xl border border-slate-200 bg-white space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div>
                            <span className="font-black text-xs text-[#0A8CA6]">{o.orderNumber}</span>
                            <div className="font-bold text-sm text-[#1A1A1A]">{o.productName} × {o.quantity}</div>
                            <div className="text-xs text-slate-600">
                              Client : <strong>{o.buyerName}</strong> • Total : {formatMoney(o.totalUsd)} • Ta part (80%) :{' '}
                              <strong>{formatMoney(o.sellerNetUsd)}</strong> • Commission Nayo Pro (20%) : {formatMoney(o.commissionUsd)}
                            </div>
                          </div>
                          <span className="px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100">
                            {ORDER_STATUS_LABEL[o.status]}
                          </span>
                        </div>
                        {(o.status === 'PAYE' || o.status === 'EN_PREPARATION') && (
                          <div className={`text-xs font-bold px-3 py-1.5 rounded-lg ${o.overdue48h ? 'bg-red-50 text-red-700' : 'bg-cyan-50 text-cyan-950'}`}>
                            {o.overdue48h
                              ? '⚠️ Tu dois envoyer, sinon remboursement !'
                              : "🔒 Paiement reçu, en attente d'envoi — envoie dans 48h (argent bloqué jusqu'à réception client)."}
                          </div>
                        )}
                        <div className="flex gap-2 flex-wrap">
                          {(o.status === 'PAYE' || o.status === 'EN_PREPARATION') && (
                            <button
                              type="button"
                              onClick={() => setShipOrderId(o.id)}
                              className="px-3 py-1.5 rounded-xl text-xs font-bold text-white cursor-pointer"
                              style={{ backgroundColor: '#1A1A1A' }}
                            >
                              J&apos;ai envoyé (+ suivi)
                            </button>
                          )}
                          {(o.status === 'ENVOYE' || o.status === 'EN_TRANSIT' || o.status === 'ARRIVE_KINSHASA') && (
                            <>
                              {(['EN_TRANSIT', 'ARRIVE_KINSHASA', 'LIVRE'] as CommerceOrderStatus[]).map((st) => (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={async () => {
                                    await api.commerceUpdateOrderStatus(o.id, st);
                                    await loadOrders();
                                  }}
                                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer"
                                >
                                  → {ORDER_STATUS_LABEL[st]}
                                </button>
                              ))}
                            </>
                          )}
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {disputes.length > 0 && (
                  <div className="space-y-1.5">
                    <h4 className="font-black text-xs text-red-700">Litiges suivis ({disputes.length})</h4>
                    {disputes.map((d) => (
                      <div key={d.id} className="text-xs p-2.5 rounded-xl bg-red-50 border border-red-200">
                        <strong>{d.orderNumber}</strong> • {d.reason} • Statut : <strong>{d.status}</strong> — {d.explanation}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ONGLET 5 : LIVRAISON & EXPERTS (P10) */}
        {tab === 'delivery' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {partners.map((p) => (
                <div key={p.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-sm text-[#1A1A1A]">{p.name}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white" style={{ backgroundColor: '#0A8CA6' }}>
                      {p.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">{p.coverage}</p>
                  <p className="text-xs font-bold text-[#1A1A1A]">Délai estimé : {p.delay} • {p.type}</p>
                </div>
              ))}
            </div>
            <div className="p-4 rounded-2xl border border-[#0A8CA6]/40 bg-cyan-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="font-black text-sm text-[#1A1A1A]">Besoin d&apos;aide pour importer, vendre ou acheter ?</h4>
                <p className="text-xs text-slate-600">Contacte nos Experts Nayo Pro vérifiés pour t&apos;accompagner.</p>
              </div>
              <button
                type="button"
                onClick={() => onOpenExperts?.()}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white whitespace-nowrap cursor-pointer"
                style={{ backgroundColor: '#1A1A1A' }}
              >
                Experts Nayo Pro
              </button>
            </div>
          </div>
        )}
      </div>

      {/* MODAL DÉTAIL + ACHAT PRODUIT */}
      {selectedProduct && (
        <div className="fixed inset-0 z-[9990] bg-black/60 flex items-center justify-center p-4 pt-safe pb-safe overscroll-contain">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3.5 shadow-2xl max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-black text-lg text-[#1A1A1A]">
                {translatedDesc?.name || selectedProduct.name}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSelectedProduct(null);
                  setTranslatedDesc(null);
                }}
                className="p-1.5 rounded-full bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Grande galerie photos */}
            <img
              src={selectedProduct.photos[activePhotoIdx] || selectedProduct.photos[0] || '/icon-512.png'}
              alt=""
              className="w-full h-52 object-cover rounded-2xl"
            />
            {selectedProduct.photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto">
                {selectedProduct.photos.map((ph, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActivePhotoIdx(idx)}
                    className={`w-12 h-12 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      idx === activePhotoIdx ? 'border-[#0A8CA6]' : 'border-transparent'
                    }`}
                  >
                    <img src={ph} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            {/* Bouton Traduction auto */}
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-500">
                Stock : {selectedProduct.stock} • Délai : {selectedProduct.deliveryDelay}
              </span>
              <button
                type="button"
                onClick={() => void handleTranslateSelected()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-bold text-[#1A1A1A] cursor-pointer"
              >
                <Languages className="w-3.5 h-3.5 text-[#0A8CA6]" />
                Traduire ({lang.toUpperCase()})
              </button>
            </div>

            <p className="text-xs text-slate-700 whitespace-pre-line">
              {translatedDesc?.description || selectedProduct.description}
            </p>

            {/* Profil Vendeur (Prompt 8) */}
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
              <div>
                <div className="font-bold text-[#1A1A1A] flex items-center gap-1">
                  {selectedProduct.sellerName}
                  {selectedProduct.sellerVerified && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black text-white" style={{ backgroundColor: '#0A8CA6' }}>
                      <ShieldCheck className="w-2.5 h-2.5" /> Vérifié
                    </span>
                  )}
                </div>
                <div className="text-slate-500">
                  {selectedProduct.country} ({selectedProduct.city}) • {selectedProduct.sellerSalesCount} vente(s)
                </div>
              </div>
              <div className="font-black text-amber-600 flex items-center gap-0.5">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                {selectedProduct.sellerRating.toFixed(1)}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 text-xs text-cyan-950 space-y-1">
              <div className="font-black">{t.escrowTag}</div>
              <div>Total : <strong>{formatMoney(selectedProduct.priceUsd * buyQty, 'USD')}</strong> ({formatMoney(selectedProduct.priceUsd * buyQty, currency)})</div>
              <div>• 80% réservé au vendeur ({formatMoney(selectedProduct.priceUsd * buyQty * 0.8, 'USD')})</div>
              <div>• 20% commission Nayo Pro ({formatMoney(selectedProduct.priceUsd * buyQty * 0.2, 'USD')})</div>
            </div>

            <form onSubmit={handleBuy} className="space-y-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-bold">Quantité :</label>
                <input
                  type="number"
                  min="1"
                  max={selectedProduct.stock || 1}
                  value={buyQty}
                  onChange={(e) => setBuyQty(Math.max(1, Number(e.target.value)))}
                  className="w-20 px-2.5 py-1.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <input
                required
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="Adresse complète de livraison (Ville, commune, quartier)"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="submit"
                  className="py-2.5 rounded-xl text-sm font-black text-white cursor-pointer"
                  style={{ backgroundColor: '#0A8CA6' }}
                >
                  {t.buyNow}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    showNotice('ok', `Utilise le chat NAYO.PRO en bas à droite pour contacter ${selectedProduct.sellerName}.`);
                  }}
                  className="py-2.5 rounded-xl text-sm font-bold text-white cursor-pointer"
                  style={{ backgroundColor: '#1A1A1A' }}
                >
                  {t.talkSeller}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL MODIFIER PRODUIT (PROMPT 2) */}
      {editingProd && (
        <div className="fixed inset-0 z-[9990] bg-black/60 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleSaveEditProduct} className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl my-auto">
            <h3 className="font-black text-base text-[#1A1A1A]">Modifier le produit</h3>
            <input
              required
              value={editingProd.name}
              onChange={(e) => setEditingProd({ ...editingProd, name: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <textarea
              rows={3}
              value={editingProd.description}
              onChange={(e) => setEditingProd({ ...editingProd, description: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                step="0.01"
                min="1"
                value={editingProd.priceUsd}
                onChange={(e) => setEditingProd({ ...editingProd, priceUsd: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <input
                type="number"
                min="0"
                value={editingProd.stock}
                onChange={(e) => setEditingProd({ ...editingProd, stock: Number(e.target.value) })}
                className="px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={() => setEditingProd(null)} className="flex-1 py-2 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer">
                Annuler
              </button>
              <button type="submit" className="flex-1 py-2 rounded-xl text-white text-xs font-bold cursor-pointer" style={{ backgroundColor: '#0A8CA6' }}>
                Enregistrer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL EXPÉDITION (PROMPT 5) */}
      {shipOrderId && (
        <div className="fixed inset-0 z-[9990] bg-black/60 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleShip} className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl my-auto">
            <h3 className="font-black text-base text-[#1A1A1A]">Expédier la commande</h3>
            <select
              value={shipCarrier}
              onChange={(e) => setShipCarrier(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="DHL">DHL Express</option>
              <option value="FedEx">FedEx</option>
              <option value="Turkish Cargo">Turkish Cargo</option>
              <option value="Nayo Relais Kinshasa">Nayo Relais Kinshasa</option>
              <option value="Autre">Autre transporteur</option>
            </select>
            <input
              required
              value={shipTracking}
              onChange={(e) => setShipTracking(e.target.value)}
              placeholder="Numéro de suivi"
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <label className="block text-xs font-bold text-slate-600">
              Date d&apos;envoi :
              <input
                type="date"
                value={shipDate}
                onChange={(e) => setShipDate(e.target.value)}
                className="w-full mt-1 px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setShipOrderId(null)} className="flex-1 py-2 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer">
                Annuler
              </button>
              <button type="submit" className="flex-1 py-2 rounded-xl text-white text-xs font-bold cursor-pointer" style={{ backgroundColor: '#0A8CA6' }}>
                Confirmer envoi
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL LITIGE (PROMPT 7) */}
      {disputeOrderId && (
        <div className="fixed inset-0 z-[9990] bg-black/60 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleDisputeSubmit} className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl my-auto">
            <h3 className="font-black text-base text-red-700">Problème — Ouvrir un litige (72h)</h3>
            <select
              value={disputeReason}
              onChange={(e) => setDisputeReason(e.target.value as CommerceDispute['reason'])}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            >
              <option value="COLIS_NON_RECU">Colis non reçu</option>
              <option value="FAUX_PRODUIT">Faux produit</option>
              <option value="PRODUIT_CASSE">Produit cassé</option>
              <option value="PRODUIT_DIFFERENT">Produit différent</option>
            </select>
            <textarea
              required
              rows={3}
              value={disputeExplanation}
              onChange={(e) => setDisputeExplanation(e.target.value)}
              placeholder="Explique le problème en quelques lignes..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <label className="block text-xs font-bold text-slate-600">
              Photo preuve (optionnel) :
              <input
                type="file"
                accept="image/*"
                className="mt-1 block text-xs"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) readFileAsDataUrl(f, (url) => setDisputePhoto(url));
                }}
              />
            </label>
            <div className="flex gap-2">
              <button type="button" onClick={() => setDisputeOrderId(null)} className="flex-1 py-2 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer">
                Annuler
              </button>
              <button type="submit" className="flex-1 py-2 rounded-xl bg-red-600 text-white text-xs font-bold cursor-pointer">
                Envoyer litige
              </button>
            </div>
          </form>
        </div>
      )}

      {/* MODAL NOTATION 1-5 (PROMPT 8) */}
      {reviewOrderId && (
        <div className="fixed inset-0 z-[9990] bg-black/60 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form onSubmit={handleReviewSubmit} className="bg-white rounded-3xl max-w-sm w-full p-5 space-y-3 shadow-2xl my-auto">
            <h3 className="font-black text-base text-[#1A1A1A]">Noter le vendeur (1 à 5 étoiles)</h3>
            <div className="flex justify-center gap-2 py-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setReviewRating(n)} className="cursor-pointer">
                  <Star className={`w-7 h-7 ${n <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                </button>
              ))}
            </div>
            <textarea
              rows={2}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Ton avis sur la livraison et la qualité..."
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
            <div className="flex gap-2">
              <button type="button" onClick={() => setReviewOrderId(null)} className="flex-1 py-2 rounded-xl bg-slate-100 text-xs font-bold cursor-pointer">
                Plus tard
              </button>
              <button type="submit" className="flex-1 py-2 rounded-xl text-white text-xs font-bold cursor-pointer" style={{ backgroundColor: '#0A8CA6' }}>
                Envoyer note
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
};
