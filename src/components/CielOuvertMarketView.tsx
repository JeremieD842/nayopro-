import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Crown,
  FileText,
  Flame,
  Heart,
  Image as ImageIcon,
  KeyRound,
  PackageCheck,
  Plus,
  Power,
  Printer,
  Radio,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Trash2,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { api, getAuthToken, uploadMediaToCloudinary } from '../lib/api.ts';
import {
  sanitizePayerNameForPrefill,
  sanitizePayerPhoneForPrefill,
  validatePayerIdentity,
} from '../../shared/paymentValidation.ts';
import {
  broadcastCielOuvertSchedule,
  formatKinshasaClockTime,
  subscribeCielOuvertOnline,
} from '../lib/cielOuvertSync.ts';
import { WORLD_CURRENCIES, useCurrency } from '../lib/currency.tsx';
import { AI_PHOTO_REJECT_MESSAGE, verifyRealProfilePhotoFile } from '../lib/documentAuthenticity.ts';
import { isFounderAdminEmail } from '../lib/firebase.ts';
import { useLanguage } from '../lib/i18n.tsx';
import { BossCielOuvertEditor } from './BossCielOuvertEditor.tsx';
import type { SubscriptionPlanId } from '../lib/subscriptionSystem.ts';
import type {
  CielOuvertFormulaConfig,
  CielOuvertFormulaId,
  CielOuvertLiveSessionSummary,
  CielOuvertMarketWindow,
  CielOuvertOrderRecord,
  CielOuvertProduct,
  CielOuvertScheduleConfig,
  CielOuvertTableRecord,
  ExpertProfile,
  InvoiceRecord,
  UserAccount,
} from '../types.ts';
import { CielOuvertLiveModal } from './CielOuvertLiveModal.tsx';

export interface CielOuvertVendor {
  id: string;
  name: string;
  tableType: string;
  tablePriceUsd: number;
  tradeKind?: 'ACHETER' | 'LOUER';
  products: Array<{
    id: string;
    name: string;
    priceUsd: number;
    description: string;
    photoUrl: string;
  }>;
  liveVideoUrl?: string;
  whatsapp: string;
  commune: string;
  status: 'ACTIF' | 'EN ATTENTE';
}

interface CielOuvertMarketViewProps {
  currentUser?: UserAccount | null;
  isAdmin?: boolean;
  onRequireAuth: () => void;
  onGoHome?: () => void;
  onStartConversation?: (vendor: CielOuvertVendor) => void;
  onOpenSubscription?: (planId?: SubscriptionPlanId) => void;
  onSellerUpgraded?: (user: UserAccount, provider?: ExpertProfile | null) => void;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Lecture fichier impossible.'));
    };
    reader.onerror = () => reject(new Error('Erreur lecture fichier.'));
    reader.readAsDataURL(file);
  });
}

function formatRemainingTableTime(expiresAt: string): string {
  const diffMs = Date.parse(expiresAt) - Date.now();
  if (!Number.isFinite(diffMs) || diffMs <= 0) return 'Expiré';
  const totalMin = Math.floor(diffMs / 60000);
  const days = Math.floor(totalMin / 1440);
  const hours = Math.floor((totalMin % 1440) / 60);
  const mins = totalMin % 60;
  if (days > 0) return `${days}j ${hours}h`;
  if (hours > 0) return `${hours}h ${String(mins).padStart(2, '0')}m`;
  return `${mins} min`;
}

export const CielOuvertMarketView: React.FC<CielOuvertMarketViewProps> = ({
  currentUser,
  isAdmin: isAdminProp = false,
  onRequireAuth,
  onGoHome,
  onSellerUpgraded,
}) => {
  useLanguage();
  const { rates: liveAdminRates } = useCurrency();
  const isBoss = Boolean(
    isFounderAdminEmail(currentUser?.email) || isAdminProp || currentUser?.role === 'ADMIN'
  );

  const [loading, setLoading] = useState(true);
  const [closedByServer, setClosedByServer] = useState(false);
  const [closedMessage, setClosedMessage] = useState('Marché Ciel Ouvert temporairement fermé.');
  const [schedule, setSchedule] = useState<CielOuvertScheduleConfig | null>(null);
  const [marketWindow, setMarketWindow] = useState<CielOuvertMarketWindow | null>(null);
  const [formulas, setFormulas] = useState<CielOuvertFormulaConfig[]>([]);
  const [tables, setTables] = useState<CielOuvertTableRecord[]>([]);
  const [myTables, setMyTables] = useState<CielOuvertTableRecord[]>([]);
  const [liveSessions, setLiveSessions] = useState<CielOuvertLiveSessionSummary[]>([]);
  const [myOrders, setMyOrders] = useState<CielOuvertOrderRecord[]>([]);
  const [sellerOrders, setSellerOrders] = useState<CielOuvertOrderRecord[]>([]);
  const [usdToCdf, setUsdToCdf] = useState<number>(() => liveAdminRates.usdToCdf);

  const [searchQuery, setSearchQuery] = useState('');
  const [showLiveLobbyModal, setShowLiveLobbyModal] = useState(false);
  const [showSellerLookupModal, setShowSellerLookupModal] = useState(false);
  const [lookupCodeInput, setLookupCodeInput] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [lookupResult, setLookupResult] = useState<{
    source: string;
    note: string;
    seller: {
      name: string;
      matricule?: string;
      tableNumber?: string;
      province?: string;
      commune?: string;
      status: string;
      inTrash: boolean;
      trashedAt?: string | null;
      trashRetainUntil?: string | null;
      photoUrl?: string;
      photos?: string[];
      contactPhone?: string;
    };
    orderSummary: {
      orderNumber?: string;
      invoiceNumber?: string;
      productName: string;
      quantity: number;
      totalAmountCdf: number;
      paymentStatus: string;
      createdAt: string;
    };
  } | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [bannerErr, setBannerErr] = useState<string | null>(null);
  const [quotaAlertMsg, setQuotaAlertMsg] = useState<string | null>(null);

  const handleSellerCodeLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = lookupCodeInput.trim();
    if (cleaned.length < 4) {
      setLookupError('Veuillez saisir votre code d’achat, de retrait ou numéro de facture.');
      return;
    }
    setLookupBusy(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await fetch('/api/public/expired-seller-lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const data = await res.json();
      if (!res.ok || !data?.found) {
        setLookupError(data?.error || 'Aucun vendeur trouvé pour ce code.');
      } else {
        setLookupResult(data);
      }
    } catch {
      setLookupError('Connexion interrompue. Veuillez réessayer.');
    } finally {
      setLookupBusy(false);
    }
  };

  // Live modal
  const [liveModalState, setLiveModalState] = useState<{
    mode: 'BROADCASTER' | 'VIEWER';
    table: CielOuvertTableRecord;
  } | null>(null);

  // Réserver une Table (= Devenir Vendeur)
  const [showReserveModal, setShowReserveModal] = useState(false);
  const [resFormulaId, setResFormulaId] = useState<CielOuvertFormulaId>('6H');
  const [resDurationDays, setResDurationDays] = useState(1);
  const [resName, setResName] = useState(() => sanitizePayerNameForPrefill(currentUser?.name));
  const [resPhone, setResPhone] = useState(() => sanitizePayerPhoneForPrefill(currentUser?.phone));
  const [resProvince, setResProvince] = useState(currentUser?.province || 'Kinshasa');
  const [resCommune, setResCommune] = useState(currentUser?.commune || 'Gombe');
  const [resVoterRef, setResVoterRef] = useState('');
  const [resPhotoUrl, setResPhotoUrl] = useState(currentUser?.avatarDataUrl || '');
  const [resPhotoName, setResPhotoName] = useState('');
  const [resOperator, setResOperator] = useState('M-Pesa');
  const [resTxRef, setResTxRef] = useState('');
  const [resConditionsAccepted, setResConditionsAccepted] = useState(false);
  const [resBusy, setResBusy] = useState(false);
  const [resError, setResError] = useState<string | null>(null);
  const [resNeedsReauth, setResNeedsReauth] = useState(false);

  useEffect(() => {
    if (currentUser && getAuthToken() && resNeedsReauth) {
      setResNeedsReauth(false);
      setResError(null);
    }
  }, [currentUser, resNeedsReauth]);

  // Seller Dashboard (gestion table, produits, vidéos, vérification code)
  const [activeSellerTab, setActiveSellerTab] = useState<'STAND' | 'ORDERS' | 'VERIFY'>('STAND');
  const [prodName, setProdName] = useState('');
  const [prodPriceCdf, setProdPriceCdf] = useState('');
  const [prodQty, setProdQty] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodPhotoUrl, setProdPhotoUrl] = useState('');
  const [prodBusy, setProdBusy] = useState(false);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const [videoTitle, setVideoTitle] = useState('');
  const [videoUrlInput, setVideoUrlInput] = useState('');

  // Vérifier un code (accessible même marché fermé !)
  const [verifyCodeInput, setVerifyCodeInput] = useState('');
  const [verifyBusy, setVerifyBusy] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    alreadyUsed?: boolean;
    message: string;
    order?: CielOuvertOrderRecord;
  } | null>(null);

  // Profil Vendeur Facile & Commande/Paiement Client
  const [viewingTable, setViewingTable] = useState<CielOuvertTableRecord | null>(null);
  const [checkoutProduct, setCheckoutProduct] = useState<CielOuvertProduct | null>(null);
  const [checkoutQty, setCheckoutQty] = useState(1);
  const [checkoutBuyerName, setCheckoutBuyerName] = useState(() => sanitizePayerNameForPrefill(currentUser?.name));
  const [checkoutBuyerPhone, setCheckoutBuyerPhone] = useState(() => sanitizePayerPhoneForPrefill(currentUser?.phone));
  const [checkoutOperator, setCheckoutOperator] = useState('M-Pesa');
  const [checkoutRef, setCheckoutRef] = useState('');
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [checkoutErr, setCheckoutErr] = useState<string | null>(null);
  const [paidOrderReceipt, setPaidOrderReceipt] = useState<{
    order: CielOuvertOrderRecord;
    invoice: InvoiceRecord;
    stockSummary: string;
  } | null>(null);

  // Boss Admin controls inside Ciel Ouvert
  const [showBossPanel, setShowBossPanel] = useState(false);
  const [schedMode, setSchedMode] = useState<'OUVERT' | 'PROGRAMME' | 'FERME'>('PROGRAMME');
  const [schedStart, setSchedStart] = useState('08:00');
  const [schedEnd, setSchedEnd] = useState('22:00');
  const [schedDate, setSchedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [schedDays, setSchedDays] = useState(7);
  const [bossBusy, setBossBusy] = useState(false);
  const [assignIdent, setAssignIdent] = useState('NAYO-CL-9121UX7');
  const [assignFormula, setAssignFormula] = useState<CielOuvertFormulaId>('10H');
  const [assignRole, setAssignRole] = useState<'VENDEUR' | 'CLIENT'>('VENDEUR');
  const [bossPrices, setBossPrices] = useState<Record<CielOuvertFormulaId, string>>({
    '2H': '5',
    '6H': '12',
    '10H': '20',
    '24H': '35',
  });
  const [bossPriceCurrencies, setBossPriceCurrencies] = useState<Record<CielOuvertFormulaId, string>>({
    '2H': 'USD',
    '6H': 'USD',
    '10H': 'USD',
    '24H': 'USD',
  });
  const [priceSaveSuccess, setPriceSaveSuccess] = useState<string | null>(null);

  const loadState = useCallback(async () => {
    try {
      const data = await api.getCielOuvertState();
      const isClosedNow = Boolean(data.closed || !data.schedule?.enabled || data.schedule?.mode === 'FERME');
      setClosedByServer(isClosedNow);
      if (data.message) setClosedMessage(data.message);
      setSchedule(data.schedule);
      setMarketWindow(data.marketWindow);
      setFormulas(data.formulas);
      setTables(data.tables);
      setMyTables(data.myTables);
      setLiveSessions(data.liveSessions);
      setMyOrders(data.myOrders);
      setSellerOrders(data.sellerOrders);
      if (data.usdToCdf) setUsdToCdf(data.usdToCdf);
      if (data.schedule) {
        setSchedMode(data.schedule.mode);
        setSchedStart(data.schedule.dailyStartTime);
        setSchedEnd(data.schedule.dailyEndTime);
        setSchedDate(data.schedule.startDateIso);
        setSchedDays(data.schedule.durationDays);
        const srcPrices = data.schedule.formulaPrices || data.schedule.formulaPricesUsd;
        if (srcPrices) {
          setBossPrices({
            '2H': String(srcPrices['2H'] ?? 5),
            '6H': String(srcPrices['6H'] ?? 12),
            '10H': String(srcPrices['10H'] ?? 20),
            '24H': String(srcPrices['24H'] ?? 35),
          });
        }
        const fallbackCur = String(data.schedule.priceCurrency || 'USD').toUpperCase();
        const perCur = data.schedule.formulaPriceCurrencies;
        setBossPriceCurrencies({
          '2H': String(perCur?.['2H'] || fallbackCur).toUpperCase(),
          '6H': String(perCur?.['6H'] || fallbackCur).toUpperCase(),
          '10H': String(perCur?.['10H'] || fallbackCur).toUpperCase(),
          '24H': String(perCur?.['24H'] || fallbackCur).toUpperCase(),
        });
      }
    } catch {
      // ignore transient network error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let lastLoadAt = Date.now();
    const runLoad = () => {
      lastLoadAt = Date.now();
      void loadState();
    };
    runLoad();
    const unsubRealtime = subscribeCielOuvertOnline(({ schedule: fsSchedule, marketWindow: fsWindow }) => {
      const isClosedNow = !fsSchedule.enabled || fsSchedule.mode === 'FERME';
      setClosedByServer(isClosedNow);
      setSchedule(fsSchedule);
      setMarketWindow(fsWindow);
      if (!isClosedNow) {
        runLoad();
      }
    });
    const onVisibility = () => {
      if (!document.hidden && Date.now() - lastLoadAt >= 60_000) {
        runLoad();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const poll = window.setInterval(() => {
      if (document.hidden) return;
      runLoad();
    }, 300_000);
    return () => {
      unsubRealtime();
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(poll);
    };
  }, [loadState]);

  // WebSocket lobby subscription for instant live updates
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(`${protocol}//${window.location.host}/ws/live`);
      ws.onopen = () => {
        ws?.send(JSON.stringify({ type: 'live:subscribe-lobby' }));
      };
      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data || '{}')) as {
            type?: string;
            liveSessions?: CielOuvertLiveSessionSummary[];
          };
          if (parsed.type === 'live:lobby' && Array.isArray(parsed.liveSessions)) {
            setLiveSessions(parsed.liveSessions);
          }
        } catch {
          // ignore
        }
      };
    } catch {
      // fallback polling handles state
    }
    return () => {
      ws?.close();
    };
  }, []);

  const primarySellerTable = useMemo(() => {
    if (!currentUser) return null;
    return myTables.find((t) => t.userId === currentUser.id) || myTables[0] || null;
  }, [myTables, currentUser]);

  const userActiveTable = useMemo(() => {
    if (!currentUser) return null;
    return (
      myTables.find(
        (t) =>
          t.userId === currentUser.id &&
          t.status === 'ACTIF' &&
          (!t.expiresAt || Date.parse(t.expiresAt) > Date.now())
      ) || null
    );
  }, [myTables, currentUser]);

  const liveMap = useMemo(() => {
    const m = new Map<string, CielOuvertLiveSessionSummary>();
    for (const s of liveSessions) m.set(s.tableId, s);
    return m;
  }, [liveSessions]);

  const filteredTables = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return tables;
    return tables.filter(
      (t) =>
        t.sellerName.toLowerCase().includes(q) ||
        t.tableNumber.toLowerCase().includes(q) ||
        t.commune.toLowerCase().includes(q) ||
        t.products.some((p) => p.name.toLowerCase().includes(q))
    );
  }, [tables, searchQuery]);

  const handleValidateAndUploadPhoto = async (
    file: File,
    onUrl: (url: string, fileName: string) => void,
    onErr: (msg: string) => void
  ) => {
    const check = await verifyRealProfilePhotoFile(file);
    if (!check.allowed) {
      onErr(check.message || AI_PHOTO_REJECT_MESSAGE);
      return;
    }
    try {
      const up = await uploadMediaToCloudinary(file, 'image').catch(() => null);
      const finalUrl = up?.url || (await fileToDataUrl(file));
      onUrl(finalUrl, file.name);
    } catch (err) {
      onErr(err instanceof Error ? err.message : 'Erreur chargement photo.');
    }
  };

  const handleOpenReserveModal = () => {
    if (!currentUser || (!isBoss && !getAuthToken())) {
      onRequireAuth();
      return;
    }
    if (userActiveTable) {
      setActiveSellerTab('STAND');
      window.scrollTo({ top: 300, behavior: 'smooth' });
      setBannerMsg(`Votre table ${userActiveTable.tableNumber} est active (Abonnement valide). Reprenez votre activité ou relancez un live.`);
      return;
    }
    setResName(sanitizePayerNameForPrefill(currentUser.name));
    setResPhone(sanitizePayerPhoneForPrefill(currentUser.phone));
    setResProvince(currentUser.province || 'Kinshasa');
    setResCommune(currentUser.commune || 'Gombe');
    setResPhotoUrl(currentUser.avatarDataUrl || '');
    setResError(null);
    setResNeedsReauth(false);
    setShowReserveModal(true);
  };

  const handleSubmitReserveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    setResError(null);
    setResNeedsReauth(false);
    if (!resConditionsAccepted) {
      setResError("Veuillez lire et cocher l'acceptation des Conditions NAYOpro avant de payer.");
      return;
    }
    if (!resVoterRef.trim() || resVoterRef.trim().length < 4) {
      setResError("La référence de votre carte d'électeur est obligatoire.");
      return;
    }
    if (!resPhotoUrl) {
      setResError('Prenez une vraie photo avec votre appareil photo (photo obligatoire).');
      return;
    }
    if (!isBoss) {
      const idCheck = validatePayerIdentity({ fullName: resName, phone: resPhone });
      if (!idCheck.ok) {
        setResError(idCheck.message || 'Vérifiez votre nom complet et VOTRE numéro Mobile Money.');
        return;
      }
      if (resTxRef.trim().length < 3) {
        setResError('Entrez la référence Mobile Money du paiement.');
        return;
      }
      if (!getAuthToken()) {
        setResNeedsReauth(true);
        setResError('Session invalide ou expirée. Reconnectez-vous ci-dessous sans perdre ce formulaire.');
        return;
      }
    }

    setResBusy(true);
    try {
      const res = await api.reserveCielOuvertTable({
        sellerName: resName.trim(),
        sellerPhone: resPhone.trim(),
        province: resProvince.trim() || 'Kinshasa',
        commune: resCommune.trim() || 'Gombe',
        voterCardRef: resVoterRef.trim(),
        sellerPhotoUrl: resPhotoUrl,
        photoFileName: resPhotoName,
        formulaId: resFormulaId,
        durationDays: resFormulaId === '24H' ? resDurationDays : 1,
        operator: isBoss ? 'COMPTE_MOTEUR_GRATUIT' : resOperator,
        transactionRef: isBoss ? `BOSS-FREE-${Date.now()}` : resTxRef.trim(),
        conditionsAccepted: true,
      });
      setShowReserveModal(false);
      setBannerMsg(
        `Table ${res.table.tableNumber} activée ! Vous êtes maintenant VENDEUR officiel (Formule ${res.table.formulaId}).`
      );
      onSellerUpgraded?.(res.user, res.provider);
      await loadState();
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : 'Erreur lors de la réservation.';
      const looksLikeAuth =
        status === 401 ||
        /session\s+(invalide|expir|r[eé]voqu)|authentification requise|veuillez vous reconnecter/i.test(msg);
      if (looksLikeAuth) {
        setResNeedsReauth(true);
      }
      setResError(msg);
    } finally {
      setResBusy(false);
    }
  };

  const handleAddProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!primarySellerTable) return;
    setBannerErr(null);
    setQuotaAlertMsg(null);
    const priceNum = Number(prodPriceCdf);
    if (!prodName.trim() || !Number.isFinite(priceNum) || priceNum <= 0) {
      setBannerErr('Entrez le nom de la marchandise et son prix en CDF.');
      return;
    }
    const qtyVal = prodQty.trim() === '' ? null : Math.max(0, Math.round(Number(prodQty)));
    setProdBusy(true);
    try {
      await api.addCielOuvertProduct(primarySellerTable.id, {
        name: prodName.trim(),
        priceCdf: Math.round(priceNum),
        stockQuantity: qtyVal,
        description: prodDesc.trim(),
        photoUrl: prodPhotoUrl || undefined,
      });
      setProdName('');
      setProdPriceCdf('');
      setProdQty('');
      setProdDesc('');
      setProdPhotoUrl('');
      setBannerMsg('Marchandise ajoutée sur votre table.');
      await loadState();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur ajout marchandise.';
      if (msg.includes('Passe à 6h')) {
        setQuotaAlertMsg(msg);
      } else {
        setBannerErr(msg);
      }
    } finally {
      setProdBusy(false);
    }
  };

  const handleAddExtraPhoto = async (file: File) => {
    if (!primarySellerTable) return;
    setBannerErr(null);
    setQuotaAlertMsg(null);
    await handleValidateAndUploadPhoto(
      file,
      async (url, fileName) => {
        try {
          await api.addCielOuvertMedia(primarySellerTable.id, { type: 'PHOTO', url, fileName });
          setBannerMsg('Photo ajoutée à votre table.');
          await loadState();
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Erreur photo.';
          if (msg.includes('Passe à 6h')) setQuotaAlertMsg(msg);
          else setBannerErr(msg);
        }
      },
      (errMsg) => setBannerErr(errMsg)
    );
  };

  const handleAddVideo = async (file?: File) => {
    if (!primarySellerTable) return;
    setBannerErr(null);
    setQuotaAlertMsg(null);
    try {
      let url = videoUrlInput.trim();
      if (file) {
        const up = await uploadMediaToCloudinary(file, 'video').catch(() => null);
        url = up?.url || (await fileToDataUrl(file));
      }
      if (!url) {
        setBannerErr('Choisissez une vidéo ou collez un lien vidéo valide.');
        return;
      }
      await api.addCielOuvertMedia(primarySellerTable.id, {
        type: 'VIDEO',
        url,
        title: videoTitle.trim() || `Vidéo Stand ${primarySellerTable.tableNumber}`,
      });
      setVideoTitle('');
      setVideoUrlInput('');
      setBannerMsg('Vidéo ajoutée à votre table.');
      await loadState();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur ajout vidéo.';
      if (msg.includes('Passe à 6h')) setQuotaAlertMsg(msg);
      else setBannerErr(msg);
    }
  };

  const handleStartLiveClick = async (tbl: CielOuvertTableRecord) => {
    setBannerErr(null);
    setQuotaAlertMsg(null);
    try {
      const res = await api.startCielOuvertLive(tbl.id, tbl.liveTitle || `Live ${tbl.tableNumber}`);
      setLiveModalState({ mode: 'BROADCASTER', table: res.table });
      await loadState();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Impossible de démarrer le Live.';
      if (msg.includes('Passe à 6h')) setQuotaAlertMsg(msg);
      else setBannerErr(msg);
    }
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingTable || !checkoutProduct) return;
    setCheckoutErr(null);
    const buyerCheck = validatePayerIdentity({
      fullName: checkoutBuyerName,
      phone: checkoutBuyerPhone,
    });
    if (!buyerCheck.ok) {
      setCheckoutErr(buyerCheck.message || 'Vérifiez votre nom complet et VOTRE numéro Mobile Money.');
      return;
    }
    setCheckoutBusy(true);
    try {
      const res = await api.placeCielOuvertOrder({
        tableId: viewingTable.id,
        productId: checkoutProduct.id,
        quantity: checkoutQty,
        buyerName: buyerCheck.cleanName || checkoutBuyerName.trim(),
        buyerPhone: buyerCheck.normalizedPhone || checkoutBuyerPhone.trim(),
        operator: checkoutOperator,
        transactionRef: checkoutRef.trim() || `PAY-${Date.now().toString(36).toUpperCase()}`,
      });
      setPaidOrderReceipt({
        order: res.order,
        invoice: res.invoice,
        stockSummary: res.stockSummary,
      });
      setViewingTable(res.table);
      setCheckoutProduct(null);
      await loadState();
    } catch (err) {
      setCheckoutErr(err instanceof Error ? err.message : 'Erreur lors du paiement.');
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyCodeInput.trim()) return;
    setVerifyBusy(true);
    try {
      const res = await api.verifyCielOuvertPickupCode(verifyCodeInput.trim());
      setVerifyResult(res);
      await loadState();
    } catch (err) {
      setVerifyResult({
        valid: false,
        message: err instanceof Error ? err.message : 'Code introuvable.',
      });
    } finally {
      setVerifyBusy(false);
    }
  };

  const handleSaveBossSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    setBossBusy(true);
    setBannerErr(null);
    try {
      const res = await api.adminUpdateCielOuvertSchedule({
        enabled: schedMode !== 'FERME',
        mode: schedMode,
        dailyStartTime: schedStart,
        dailyEndTime: schedEnd,
        startDateIso: schedDate,
        durationDays: schedDays,
      });
      if (!res?.firestoreConfirmed || !res?.schedule) {
        throw new Error('Enregistrement Firestore non confirmé. Programmation non modifiée.');
      }
      setSchedule(res.schedule);
      setMarketWindow(res.marketWindow);
      setFormulas(res.formulas);
      broadcastCielOuvertSchedule(res.schedule, res.marketWindow);
      const timeStr = formatKinshasaClockTime(
        res.confirmedAtIso ? Date.parse(res.confirmedAtIso) : Date.now()
      );
      setBannerMsg(
        `Enregistré pour tout le monde - ${timeStr} (Kinshasa) · Programmation Marché (${res.schedule.mode} · ${schedStart}→${schedEnd} · ${schedDays}j).`
      );
      await loadState();
    } catch (err) {
      setBannerErr(err instanceof Error ? err.message : 'Erreur programmation marché Firestore.');
    } finally {
      setBossBusy(false);
    }
  };

  const handleSaveBossPrices = async (e: React.FormEvent) => {
    e.preventDefault();
    setBossBusy(true);
    setBannerErr(null);
    setPriceSaveSuccess(null);
    try {
      const formulaPrices: Record<CielOuvertFormulaId, number> = {
        '2H': Math.max(0.01, Number(bossPrices['2H']) || 5),
        '6H': Math.max(0.01, Number(bossPrices['6H']) || 12),
        '10H': Math.max(0.01, Number(bossPrices['10H']) || 20),
        '24H': Math.max(0.01, Number(bossPrices['24H']) || 35),
      };
      const res = await api.adminUpdateCielOuvertSchedule({
        priceCurrency: bossPriceCurrencies['2H'] || 'USD',
        formulaPriceCurrencies: bossPriceCurrencies,
        formulaPrices,
      });
      if (!res?.firestoreConfirmed || !res?.schedule) {
        throw new Error('Enregistrement Firestore non confirmé. Prix non modifiés.');
      }
      setSchedule(res.schedule);
      setMarketWindow(res.marketWindow);
      setFormulas(res.formulas);
      broadcastCielOuvertSchedule(res.schedule, res.marketWindow);
      const timeStr = formatKinshasaClockTime(
        res.confirmedAtIso ? Date.parse(res.confirmedAtIso) : Date.now()
      );
      const summary = (['2H', '6H', '10H', '24H'] as CielOuvertFormulaId[])
        .map((id) => `${id}: ${formulaPrices[id]} ${bossPriceCurrencies[id]}`)
        .join(' · ');
      const msg = `Enregistré pour tout le monde - ${timeStr} (Kinshasa) · Nouveaux prix actifs : ${summary}`;
      setPriceSaveSuccess(msg);
      setBannerMsg(msg);
    } catch (err) {
      setBannerErr(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde des prix Firestore.');
    } finally {
      setBossBusy(false);
    }
  };

  const handleToggleBossMasterSwitch = async () => {
    if (!schedule) {
      setBannerErr('Chargement de l’état réel Firestore en cours, patientez un instant.');
      return;
    }
    setBossBusy(true);
    setBannerErr(null);
    try {
      const nextTarget = !schedule.enabled;
      const res = await api.adminToggleCielOuvert(nextTarget);
      if (!res?.firestoreConfirmed || !res?.schedule) {
        throw new Error('Enregistrement Firestore non confirmé. État du Marché inchangé.');
      }
      setSchedule(res.schedule);
      setMarketWindow(res.marketWindow);
      setFormulas(res.formulas);
      if (res.usdToCdf) setUsdToCdf(res.usdToCdf);
      broadcastCielOuvertSchedule(res.schedule, res.marketWindow);
      const timeStr = formatKinshasaClockTime(
        res.confirmedAtIso ? Date.parse(res.confirmedAtIso) : Date.now()
      );
      setBannerMsg(
        res.schedule.enabled
          ? `Enregistré pour tout le monde - ${timeStr} (Kinshasa) : MARCHÉ CIEL OUVERT ACTIVÉ (${res.schedule.mode}).`
          : `Enregistré pour tout le monde - ${timeStr} (Kinshasa) : MARCHÉ CIEL OUVERT DÉSACTIVÉ — Le marché est immédiatement fermé pour le public (données conservées).`
      );
    } catch (err) {
      setBannerErr(err instanceof Error ? err.message : 'Erreur lors du basculement Firestore.');
    } finally {
      setBossBusy(false);
    }
  };

  const handleBossAssignFree = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignIdent.trim()) return;
    setBossBusy(true);
    try {
      const res = await api.adminAssignCielOuvertTable({
        identifier: assignIdent.trim(),
        formulaId: assignFormula,
        targetRole: assignRole,
      });
      setBannerMsg(
        `Compte Moteur (0 FC) : ${res.user.name} (${res.user.matricule}) mis à jour -> ${assignRole} · Table ${res.table.tableNumber} (${assignFormula}).`
      );
      await loadState();
    } catch (err) {
      setBannerErr(err instanceof Error ? err.message : 'Erreur attribution gratuite.');
    } finally {
      setBossBusy(false);
    }
  };

  const selectedFormulaObj = useMemo(
    () => formulas.find((f) => f.id === resFormulaId) || formulas[0],
    [formulas, resFormulaId]
  );

  const isPubliclyClosed = !isBoss && (closedByServer || (schedule !== null && (!schedule.enabled || schedule.mode === 'FERME')));

  if (!loading && isPubliclyClosed) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-3xl p-8 shadow-xl text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-slate-100 dark:bg-slate-800 text-[#071A3E] dark:text-[#FFC107] flex items-center justify-center">
            <Power className="w-8 h-8" />
          </div>
          <div className="space-y-2">
            <span className="inline-block px-3 py-1 rounded-full bg-red-100 text-red-800 text-xs font-black uppercase tracking-wider">
              Accès fermé
            </span>
            <h1 className="font-display font-black text-2xl text-[#071A3E] dark:text-white">
              Marché Ciel Ouvert temporairement fermé
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              {closedMessage || 'Le Marché Ciel Ouvert est actuellement désactivé par l’administration NAYOpro. Revenez dès sa réouverture.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (onGoHome) onGoHome();
              else window.location.hash = '';
            }}
            className="px-6 py-3 rounded-2xl bg-[#071A3E] hover:bg-black text-[#FFC107] font-black text-sm shadow-md"
          >
            Retour à l’accueil
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-6">
      {/* EN-TÊTE MARCHÉ PROGRAMMABLE */}
      <div className="bg-gradient-to-br from-[#071A3E] via-[#0B2A5B] to-[#0E3A78] text-white rounded-3xl p-5 sm:p-7 shadow-xl border border-white/10">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FFC107] text-[#071A3E] text-xs font-black uppercase tracking-wider">
                <Flame className="w-3.5 h-3.5" />
                Ciel Ouvert 2026
              </span>
              {marketWindow && (
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
                    marketWindow.isOpen
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40'
                      : 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  {marketWindow.isOpen ? 'OUVERT EN DIRECT' : marketWindow.status}
                </span>
              )}
              {liveSessions.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowLiveLobbyModal(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-xs font-black animate-pulse transition-transform active:scale-95 cursor-pointer shadow"
                  title="Voir la liste de tous les lives en cours"
                >
                  <Radio className="w-3.5 h-3.5" />
                  {liveSessions.length} Live(s) en cours (Voir)
                </button>
              )}
            </div>
            <h1 className="font-display font-black text-2xl sm:text-3xl tracking-tight">
              {schedule?.title || 'Grand Marché Ciel Ouvert NAYOpro'}
            </h1>
            <p className="text-xs sm:text-sm text-slate-200">
              {schedule?.subtitle || marketWindow?.reason || 'Horaires programmables Kinshasa · Vrai Live TikTok-style · Code + Facture automatique'}
            </p>
            {marketWindow && (
              <p className="text-[11px] text-cyan-200 font-semibold flex flex-wrap items-center gap-3">
                <span>
                  <Calendar className="w-3.5 h-3.5 inline mr-1" />
                  Horaires : {marketWindow.dailyStartTime} → {marketWindow.dailyEndTime} (Kinshasa :{' '}
                  {marketWindow.kinshasaNowLabel}) · Durée : {marketWindow.durationDays} jour(s) · Taux : 1 USD = {usdToCdf.toLocaleString('fr-FR')} FC
                </span>
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenReserveModal}
              className={`px-5 py-3 rounded-2xl font-black text-sm shadow-lg inline-flex items-center gap-2 transition-transform active:scale-95 ${
                userActiveTable
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] ring-2 ring-emerald-300 animate-pulse'
                  : 'bg-[#FFC107] hover:bg-amber-300 text-[#071A3E]'
              }`}
            >
              <Store className="w-4 h-4" />
              <span>
                {!currentUser
                  ? 'Se connecter / Réserver'
                  : userActiveTable
                  ? "Reprendre l'activité (Accès direct)"
                  : isBoss
                  ? 'Réserver une Table (0 FC Boss)'
                  : 'Réserver une Table (Devenir Vendeur)'}
              </span>
            </button>
            {isBoss && (
              <>
                <button
                  type="button"
                  disabled={bossBusy}
                  onClick={handleToggleBossMasterSwitch}
                  className={`px-4 py-3 rounded-2xl text-xs font-black shadow-lg inline-flex items-center gap-1.5 transition-transform active:scale-95 ${
                    schedule?.enabled
                      ? 'bg-[#071A3E] text-white hover:bg-black hover:text-red-300 border border-amber-300'
                      : 'bg-emerald-500 text-[#071A3E] hover:bg-emerald-400'
                  }`}
                  title="BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ]"
                >
                  <Radio className={`w-3.5 h-3.5 ${schedule?.enabled ? 'animate-pulse text-red-500' : ''}`} />
                  <span>MARCHÉ : {schedule?.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowBossPanel((v) => !v)}
                  className="px-4 py-3 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/50 text-emerald-200 font-extrabold text-xs inline-flex items-center gap-1.5"
                >
                  <Crown className="w-4 h-4 text-[#FFC107]" />
                  <span>Contrôle Boss (0 FC)</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* LES 4 FORMULES (2H, 6H, 10H, 24H) — PRIX FC & USD, DURÉE, PHOTOS, VIDÉOS, LIVE, BANDEAU, COMMISSION */}
        {formulas.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
            {formulas.map((f) => {
              const durationText = f.durationLabel || (f.id === '2H' ? '2 h' : f.id === '6H' ? '6 h' : f.id === '10H' ? '10 h' : '24 h');
              const liveEnabled = f.liveAllowed !== undefined ? f.liveAllowed : f.maxLiveMinutes > 0;
              const liveHrs = Math.round((f.maxLiveMinutes / 60) * 10) / 10;
              const liveText = liveEnabled
                ? `Inclus (max ${f.maxLiveMinutes % 60 === 0 ? `${liveHrs} h` : `${f.maxLiveMinutes} min`})`
                : 'Non inclus';
              const hasBanner = f.bannerIncluded !== undefined ? f.bannerIncluded : Boolean(schedule?.bannerText);
              const bannerValue = hasBanner ? (f.bannerLabel || schedule?.bannerText || 'MARCHÉ CIEL OUVERT - EN DIRECT') : 'Non inclus';
              const commVal = f.commissionPercent !== undefined ? f.commissionPercent : (schedule?.commissionPercent ?? 0);
              return (
                <div
                  key={f.id}
                  className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block px-2.5 py-0.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-black text-xs">
                        Formule {durationText}
                      </span>
                      <p className="font-bold text-xs text-white mt-1.5">{f.label}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-black text-sm text-[#FFC107] block">
                        {f.priceCdf.toLocaleString('fr-FR')} FC
                      </span>
                      <span className="text-xs font-extrabold text-white block">
                        {Number(f.priceUsd).toLocaleString('fr-FR')} $ USD
                      </span>
                      {isBoss && (
                        <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded bg-emerald-500/25 border border-emerald-400/40 text-[9px] font-black text-emerald-200 uppercase">
                          0 FC (Boss)
                        </span>
                      )}
                    </div>
                  </div>
                  <dl className="grid grid-cols-2 gap-x-2 gap-y-1 text-[11px] border-t border-white/15 pt-2.5">
                    <div className="text-slate-300">Durée :</div>
                    <div className="text-white font-bold text-right">{durationText}</div>
                    <div className="text-slate-300">Photos :</div>
                    <div className="text-white font-bold text-right">{f.maxPhotos} max</div>
                    <div className="text-slate-300">Vidéos :</div>
                    <div className="text-white font-bold text-right">{f.maxVideos} max</div>
                    <div className="text-slate-300">Live :</div>
                    <div className="text-white font-bold text-right">{liveText}</div>
                    <div className="text-slate-300">Commission :</div>
                    <div className="text-white font-bold text-right">{commVal} %</div>
                    <div className="col-span-2 pt-1 border-t border-white/10 text-[10.5px]">
                      <span className="text-slate-300">Bandeau : </span>
                      <span className={hasBanner ? 'text-[#FFC107] font-bold' : 'text-slate-400 font-semibold'}>
                        {hasBanner ? `Inclus (${bannerValue})` : 'Non inclus'}
                      </span>
                    </div>
                  </dl>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MESSAGES DE STATUT / ALERTE QUOTA "Passe à 6h, 10h ou 24h" */}
      {quotaAlertMsg && (
        <div className="bg-amber-50 border-2 border-amber-400 text-amber-950 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 font-extrabold text-sm">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <span>Limite atteinte : {quotaAlertMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setResFormulaId('6H');
              setShowReserveModal(true);
            }}
            className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-extrabold text-xs shrink-0"
          >
            Passer à 6h, 10h ou 24h
          </button>
        </div>
      )}
      {bannerMsg && (
        <div className="bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-2xl p-3.5 text-sm font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {bannerMsg}
          </span>
          <button type="button" onClick={() => setBannerMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
      {bannerErr && (
        <div className="bg-red-50 border border-red-300 text-red-900 rounded-2xl p-3.5 text-sm font-bold flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            {bannerErr}
          </span>
          <button type="button" onClick={() => setBannerErr(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* PANNEAU CONTRÔLE BOSS COMPTE MOTEUR (0 FC, PROGRAMMATION HORAIRES, ATTRIBUTION TABLE GRATUITE) */}
      {isBoss && showBossPanel && (
        <div className="bg-white dark:bg-slate-900 border-2 border-[#FFC107] rounded-3xl p-5 shadow-lg space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-black text-base text-[#071A3E] dark:text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-[#FFC107]" />
              Compte Moteur · Programmation Marché & Attribution Gratuite (0 FC)
            </h2>
            <button type="button" onClick={() => setShowBossPanel(false)} className="text-slate-400 hover:text-slate-700">
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ] */}
          <div
            className={`p-4 sm:p-5 rounded-2xl border-2 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow ${
              schedule?.enabled
                ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 border-amber-300 text-[#071A3E]'
                : 'bg-slate-950 border-red-500/70 text-white'
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                  schedule?.enabled ? 'bg-[#071A3E] text-[#FFC107] ring-2 ring-amber-300' : 'bg-red-500/20 text-red-400 border border-red-500/40'
                }`}
              >
                <Radio className={`w-5 h-5 ${schedule?.enabled ? 'animate-pulse' : ''}`} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] font-black uppercase px-2 py-0.5 rounded-full bg-[#071A3E] text-[#FFC107]">
                    BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ]
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                      schedule?.enabled ? 'bg-emerald-600 text-white' : 'bg-red-600 text-white'
                    }`}
                  >
                    {schedule?.enabled ? '● MARCHÉ ACTIVÉ' : '○ MARCHÉ DÉSACTIVÉ'}
                  </span>
                </div>
                <p className="text-xs font-black mt-1 leading-snug">
                  {schedule?.enabled
                    ? 'Programmation automatique en cours (08:00 - 22:00 Kinshasa) — Marché & Bandes visibles'
                    : 'Interrupteur Général Coupé — Aucun bandeau, aucun bouton ENTRER chez les clients'}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={bossBusy}
              onClick={handleToggleBossMasterSwitch}
              className={`min-h-[46px] px-6 py-2.5 rounded-xl text-xs sm:text-sm font-black shadow flex items-center justify-center gap-2 shrink-0 ${
                schedule?.enabled
                  ? 'bg-[#071A3E] hover:bg-black text-white hover:text-red-300'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-[#071A3E]'
              }`}
            >
              {bossBusy ? (
                <Clock className="w-4 h-4 animate-spin" />
              ) : schedule?.enabled ? (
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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* 1. PROGRAMMER LES HEURES */}
            <form onSubmit={handleSaveBossSchedule} className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 space-y-3 border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                1. Programmer les heures d’ouverture & durée (Kinshasa UTC+1)
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <label className="text-xs font-bold space-y-1">
                  <span>Mode</span>
                  <select
                    value={schedMode}
                    onChange={(e) => setSchedMode(e.target.value as 'OUVERT' | 'PROGRAMME' | 'FERME')}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white text-slate-900"
                  >
                    <option value="PROGRAMME">PROGRAMME (Heures)</option>
                    <option value="OUVERT">OUVERT</option>
                    <option value="FERME">FERME</option>
                  </select>
                </label>
                <label className="text-xs font-bold space-y-1">
                  <span>Début (ex: 08:00)</span>
                  <input
                    type="time"
                    value={schedStart}
                    onChange={(e) => setSchedStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white text-slate-900"
                  />
                </label>
                <label className="text-xs font-bold space-y-1">
                  <span>Fin (ex: 22:00)</span>
                  <input
                    type="time"
                    value={schedEnd}
                    onChange={(e) => setSchedEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white text-slate-900"
                  />
                </label>
                <label className="text-xs font-bold space-y-1">
                  <span>Date début</span>
                  <input
                    type="date"
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white text-slate-900"
                  />
                </label>
                <label className="text-xs font-bold space-y-1">
                  <span>Nombre de jours</span>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={schedDays}
                    onChange={(e) => setSchedDays(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white text-slate-900"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={bossBusy}
                className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-extrabold text-xs"
              >
                Enregistrer les horaires du marché
              </button>
            </form>

            {/* 2. ATTRIBUER UNE TABLE */}
            <form onSubmit={handleBossAssignFree} className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 space-y-3 border border-slate-200 dark:border-slate-700">
              <p className="text-xs font-black uppercase tracking-wider text-slate-700 dark:text-slate-200">
                2. Attribuer une Table / Changer Formule ou Rôle (0 FC)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <input
                  type="text"
                  value={assignIdent}
                  onChange={(e) => setAssignIdent(e.target.value)}
                  placeholder="Matricule ou Email (ex: NAYO-CL-9121UX7)"
                  className="sm:col-span-3 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                />
                <select
                  value={assignRole}
                  onChange={(e) => setAssignRole(e.target.value as 'VENDEUR' | 'CLIENT')}
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white text-slate-900"
                >
                  <option value="VENDEUR">VENDEUR + Table</option>
                  <option value="CLIENT">CLIENT</option>
                </select>
                <select
                  value={assignFormula}
                  onChange={(e) => setAssignFormula(e.target.value as CielOuvertFormulaId)}
                  className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white text-slate-900"
                >
                  <option value="2H">Formule 2H</option>
                  <option value="6H">Formule 6H</option>
                  <option value="10H">Formule 10H</option>
                  <option value="24H">Formule 24H</option>
                </select>
                <button
                  type="submit"
                  disabled={bossBusy}
                  className="rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs px-3 py-2"
                >
                  Activer (0 FC)
                </button>
              </div>
            </form>
          </div>

          {/* 3. MODIFIER LES PRIX DES FORMULES CIEL OUVERT (BIEN VISIBLE, TOUJOURS OUVERT) */}
          <form
            onSubmit={handleSaveBossPrices}
            className="rounded-2xl border-2 border-amber-400 bg-amber-50 dark:bg-slate-800 p-4 sm:p-5 space-y-4 shadow-md"
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="font-display font-black text-sm sm:text-base uppercase tracking-wide text-[#071A3E] dark:text-[#FFC107]">
                3. MODIFIER LES PRIX DES FORMULES CIEL OUVERT
              </h3>
              <span className="text-[11px] font-bold text-amber-900 dark:text-amber-200">
                Clients &amp; Vendeurs voient immédiatement les nouveaux prix en haut
              </span>
            </div>

            {priceSaveSuccess && (
              <div className="p-3 rounded-xl bg-emerald-100 border border-emerald-400 text-emerald-950 text-xs font-extrabold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{priceSaveSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(['2H', '6H', '10H', '24H'] as CielOuvertFormulaId[]).map((fid) => (
                <div
                  key={fid}
                  className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-300 dark:border-slate-700 p-3.5 space-y-2 shadow-sm"
                >
                  <p className="text-xs font-black text-[#071A3E] dark:text-white uppercase">
                    Formule {fid}
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="any"
                      min="0.01"
                      required
                      aria-label={`Prix Formule ${fid}`}
                      value={bossPrices[fid]}
                      onChange={(e) => setBossPrices((prev) => ({ ...prev, [fid]: e.target.value }))}
                      placeholder="Prix"
                      className="w-full min-w-0 h-11 rounded-xl border-2 border-slate-300 focus:border-[#00C2A8] focus:outline-none px-3 text-base font-black text-[#071A3E]"
                    />
                    <select
                      aria-label={`Monnaie Formule ${fid}`}
                      value={bossPriceCurrencies[fid]}
                      onChange={(e) =>
                        setBossPriceCurrencies((prev) => ({ ...prev, [fid]: e.target.value }))
                      }
                      className="h-11 rounded-xl border-2 border-slate-300 bg-slate-50 px-2 text-xs font-black text-[#071A3E] shrink-0"
                    >
                      <option value="USD">USD ($)</option>
                      <option value="EUR">EUR (€)</option>
                      <option value="CDF">CDF (FC)</option>
                      <option value="XAF">XAF (FCFA)</option>
                      <option value="XOF">XOF (FCFA)</option>
                      <option value="BRL">BRL (R$)</option>
                      {WORLD_CURRENCIES.filter(
                        (c) => !['USD', 'EUR', 'CDF', 'XAF', 'XOF', 'BRL'].includes(c.code)
                      ).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              ))}
            </div>

            <button
              type="submit"
              disabled={bossBusy}
              className="w-full sm:w-auto min-h-[48px] px-7 py-3 rounded-2xl bg-[#071A3E] hover:bg-black text-[#FFC107] font-black text-xs sm:text-sm uppercase tracking-wide shadow-lg disabled:opacity-60"
            >
              {bossBusy ? 'Enregistrement en cours...' : 'ENREGISTRER LES NOUVEAUX PRIX'}
            </button>
          </form>

          {/* 4. LIMITES, BANDEAU & COMMISSION (OPC) */}
          <BossCielOuvertEditor
            defaultExpanded={false}
            compactHeader={true}
            onSaved={() => {
              void loadState();
              setBannerMsg('Modifications Marché Ciel Ouvert enregistrées et actives immédiatement partout.');
            }}
          />
        </div>
      )}

      {/* ESPACE VENDEUR FACILE & VÉRIFICATION DE CODE (TOUJOURS ACTIF MÊME MARCHÉ FERMÉ) */}
      {(primarySellerTable || currentUser) && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {primarySellerTable?.sellerPhotoUrl && (
                <img
                  src={primarySellerTable.sellerPhotoUrl}
                  alt={primarySellerTable.sellerName}
                  className="w-12 h-12 rounded-2xl object-cover border-2 border-[#00C2A8]"
                />
              )}
              <div>
                <h2 className="font-display font-black text-lg text-[#071A3E] dark:text-white flex items-center gap-2">
                  {primarySellerTable
                    ? `Ma Table Vendeur · ${primarySellerTable.tableNumber}`
                    : 'Vérifier un Code & Achats'}
                  {primarySellerTable && (
                    <span className="px-2.5 py-0.5 rounded-full bg-[#00C2A8]/15 text-[#008C79] text-xs font-black">
                      Formule {primarySellerTable.formulaId}
                    </span>
                  )}
                </h2>
                {primarySellerTable && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Temps restant : <strong>{formatRemainingTableTime(primarySellerTable.expiresAt)}</strong> · Photos :{' '}
                    <strong>
                      {primarySellerTable.photos.length}/{primarySellerTable.maxPhotos}
                    </strong>{' '}
                    · Vidéos :{' '}
                    <strong>
                      {primarySellerTable.videos.length}/{primarySellerTable.maxVideos}
                    </strong>
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {primarySellerTable && (
                <button
                  type="button"
                  onClick={() => void handleStartLiveClick(primarySellerTable)}
                  className="px-4 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs inline-flex items-center gap-2 shadow-md"
                >
                  <Radio className="w-4 h-4 animate-pulse" />
                  <span>Passer en live</span>
                </button>
              )}
              {primarySellerTable && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveSellerTab('STAND')}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold ${
                      activeSellerTab === 'STAND' ? 'bg-[#071A3E] text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Ma Table ({primarySellerTable.products.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveSellerTab('ORDERS')}
                    className={`px-3 py-2 rounded-xl text-xs font-extrabold ${
                      activeSellerTab === 'ORDERS' ? 'bg-[#071A3E] text-white' : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    Commandes ({sellerOrders.length})
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setActiveSellerTab('VERIFY')}
                className={`px-3 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1 ${
                  activeSellerTab === 'VERIFY' || !primarySellerTable
                    ? 'bg-[#FFC107] text-[#071A3E]'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Vérifier un code</span>
              </button>
            </div>
          </div>

          {/* ONGLET VÉRIFIER UN CODE (DISPONIBLE MÊME APRÈS FERMETURE DU MARCHÉ) */}
          {(activeSellerTab === 'VERIFY' || !primarySellerTable) && (
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 space-y-3">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                Vérification de code client (fonctionne même après la fin du marché — 1 seul usage validé)
              </p>
              <form onSubmit={handleVerifyCode} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={verifyCodeInput}
                  onChange={(e) => setVerifyCodeInput(e.target.value.toUpperCase())}
                  placeholder="Entrez le code client (ex: NYP-123456)"
                  className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono font-bold bg-white text-slate-900"
                />
                <button
                  type="submit"
                  disabled={verifyBusy}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] text-white font-extrabold text-sm"
                >
                  {verifyBusy ? 'Vérification...' : 'Vérifier le code'}
                </button>
              </form>
              {verifyResult && (
                <div
                  className={`p-3.5 rounded-xl border text-sm font-extrabold flex flex-col gap-1 ${
                    verifyResult.valid
                      ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                      : 'bg-red-50 border-red-400 text-red-900'
                  }`}
                >
                  <span>{verifyResult.message}</span>
                  {verifyResult.order && (
                    <span className="text-xs font-semibold">
                      Client : {verifyResult.order.buyerName} · {verifyResult.order.productName} ×{' '}
                      {verifyResult.order.quantity} · Facture {verifyResult.order.invoiceNumber} ·{' '}
                      {verifyResult.order.totalAmountCdf.toLocaleString('fr-FR')} CDF
                    </span>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ONGLET GESTION TABLE (AJOUTER MARCHANDISE AVEC PRIX + QUANTITÉ OPTIONNELLE + PHOTOS + VIDÉOS) */}
          {primarySellerTable && activeSellerTab === 'STAND' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <form onSubmit={handleAddProduct} className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-[#071A3E] dark:text-white">
                  Ajouter une marchandise sur ma table
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                    placeholder="Nom du produit *"
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                    required
                  />
                  <input
                    type="number"
                    min={100}
                    value={prodPriceCdf}
                    onChange={(e) => setProdPriceCdf(e.target.value)}
                    placeholder="Prix (CDF) *"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                    required
                  />
                  <input
                    type="number"
                    min={0}
                    value={prodQty}
                    onChange={(e) => setProdQty(e.target.value)}
                    placeholder="Quantité (optionnel, ex: 5)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                  />
                  <input
                    type="text"
                    value={prodDesc}
                    onChange={(e) => setProdDesc(e.target.value)}
                    placeholder="Description courte"
                    className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="px-3 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>{prodPhotoUrl ? 'Photo prête ✓' : 'Prendre une photo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) {
                          void handleValidateAndUploadPhoto(
                            f,
                            (url) => setProdPhotoUrl(url),
                            (errMsg) => setBannerErr(errMsg)
                          );
                        }
                      }}
                    />
                  </label>
                  <label className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Galerie</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) {
                          void handleValidateAndUploadPhoto(
                            f,
                            (url) => setProdPhotoUrl(url),
                            (errMsg) => setBannerErr(errMsg)
                          );
                        }
                      }}
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={prodBusy}
                    className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{prodBusy ? 'Ajout...' : 'Publier sur la table'}</span>
                  </button>
                </div>
              </form>

              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 space-y-3">
                <p className="text-xs font-black uppercase tracking-wider text-[#071A3E] dark:text-white">
                  Photos & Vidéos (Quotas Formule {primarySellerTable.formulaId})
                </p>
                <div className="flex flex-wrap gap-2">
                  <label className="px-3 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                    <Camera className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Prendre une photo ({primarySellerTable.photos.length}/{primarySellerTable.maxPhotos})</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleAddExtraPhoto(f);
                      }}
                    />
                  </label>
                  <label className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5 cursor-pointer">
                    <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8]" />
                    <span>Galerie</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (f) void handleAddExtraPhoto(f);
                      }}
                    />
                  </label>
                  <input
                    ref={videoInputRef}
                    type="file"
                    accept="video/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleAddVideo(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => videoInputRef.current?.click()}
                    className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-slate-800 inline-flex items-center gap-1.5"
                  >
                    <Video className="w-3.5 h-3.5" />
                    <span>+ Vidéo ({primarySellerTable.videos.length}/{primarySellerTable.maxVideos})</span>
                  </button>
                </div>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={videoTitle}
                    onChange={(e) => setVideoTitle(e.target.value)}
                    placeholder="Titre vidéo"
                    className="w-1/3 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-900"
                  />
                  <input
                    type="url"
                    value={videoUrlInput}
                    onChange={(e) => setVideoUrlInput(e.target.value)}
                    placeholder="Lien vidéo (https://...)"
                    className="flex-1 rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white text-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() => void handleAddVideo()}
                    className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold"
                  >
                    OK
                  </button>
                </div>

                {/* Liste des produits actuels du vendeur avec stock automatique */}
                <div className="space-y-2 max-h-44 overflow-y-auto pt-1">
                  {primarySellerTable.products.map((p) => {
                    const remaining = p.stockQuantity === null ? null : Math.max(0, p.stockQuantity - (p.soldQuantity || 0));
                    return (
                      <div
                        key={p.id}
                        className="bg-white dark:bg-slate-900 rounded-xl p-2.5 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-extrabold truncate">{p.name}</p>
                          <p className="text-[11px] text-slate-500">
                            {p.priceCdf.toLocaleString('fr-FR')} CDF ·{' '}
                            {p.stockQuantity === null ? (
                              <span>{p.soldQuantity || 0} payé(s) (Stock libre)</span>
                            ) : remaining === 0 ? (
                              <span className="text-red-600 font-bold">Quantité vide / Épuisé</span>
                            ) : (
                              <span className="text-emerald-700 font-bold">
                                {p.soldQuantity || 0} payés, {remaining} restants
                              </span>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteCielOuvertProduct(primarySellerTable.id, p.id);
                            await loadState();
                          }}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                          title="Supprimer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* ONGLET COMMANDES & PAIEMENTS REÇUS */}
          {primarySellerTable && activeSellerTab === 'ORDERS' && (
            <div className="space-y-2.5">
              {sellerOrders.length === 0 ? (
                <p className="text-xs text-slate-500 py-3">Aucune commande reçue pour le moment.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {sellerOrders.map((ord) => (
                    <div
                      key={ord.id}
                      className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50 dark:bg-slate-800/50 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-xs text-[#071A3E] dark:text-white">
                          {ord.productName} × {ord.quantity}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            ord.codeStatus === 'UTILISÉ'
                              ? 'bg-slate-200 text-slate-700'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {ord.codeStatus === 'UTILISÉ' ? 'Code utilisé' : `Code : ${ord.pickupCode}`}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Client : {ord.buyerName} ({ord.buyerPhone}) ·{' '}
                        <strong>{ord.totalAmountCdf.toLocaleString('fr-FR')} CDF</strong> ({ord.operator})
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Facture : {ord.invoiceNumber} ·{' '}
                        {ord.remainingAfterOrder === null
                          ? 'Stock libre'
                          : ord.remainingAfterOrder === 0
                            ? 'Quantité vide'
                            : `${ord.remainingAfterOrder} restant(s)`}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* BARRE DE RECHERCHE VENDEURS / MARCHANDISES */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Rechercher un vendeur, un numéro de table (TBL-9121) ou un produit..."
            className="w-full pl-10 pr-4 py-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => {
            setLookupError(null);
            setLookupResult(null);
            setShowSellerLookupModal(true);
          }}
          className="px-4 py-3 rounded-2xl bg-[#071A3E] hover:bg-[#0D2E68] text-white text-xs font-black flex items-center justify-center gap-2 shrink-0"
        >
          <KeyRound className="w-4 h-4 text-[#FFC107]" />
          <span>Retrouver un vendeur (code / facture)</span>
        </button>
      </div>

      {/* VITRINE DES TABLES VENDEURS (PROFIL FACILE + LIVE TIKTOK + STOCK + COMMANDE) */}
      {loading ? (
        <div className="py-12 text-center text-sm text-slate-500">Chargement des tables du Marché Ciel Ouvert...</div>
      ) : filteredTables.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl p-8 text-center border border-slate-200 dark:border-slate-800 space-y-3">
          <Store className="w-10 h-10 text-slate-400 mx-auto" />
          <p className="font-bold text-sm">Aucune table trouvée pour cette recherche.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTables.map((tbl) => {
            const live = liveMap.get(tbl.id);
            const isLive = Boolean(tbl.isLiveNow || live?.isLive);
            return (
              <div
                key={tbl.id}
                className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex flex-col"
              >
                {/* Carte Vendeur + Photo réelle + Badge Live */}
                <div className="p-4 bg-gradient-to-r from-[#071A3E] to-[#0D2E68] text-white flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={tbl.sellerPhotoUrl}
                      alt={tbl.sellerName}
                      className="w-12 h-12 rounded-2xl object-cover border-2 border-[#FFC107] shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-black text-sm truncate">{tbl.sellerName}</span>
                        <BadgeCheck className="w-4 h-4 text-[#00C2A8] shrink-0" />
                      </div>
                      <p className="text-[11px] text-slate-200 truncate">
                        {tbl.tableNumber} · {tbl.commune} · Formule {tbl.formulaId}
                      </p>
                    </div>
                  </div>
                  {isLive ? (
                    <button
                      type="button"
                      onClick={() => setLiveModalState({ mode: 'VIEWER', table: tbl })}
                      className="px-3 py-1.5 rounded-full bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-black flex items-center gap-1 animate-pulse shrink-0"
                    >
                      <Radio className="w-3 h-3" />
                      <span>LIVE</span>
                    </button>
                  ) : (
                    <span className="px-2.5 py-1 rounded-full bg-white/10 text-[10px] font-bold shrink-0">
                      {formatRemainingTableTime(tbl.expiresAt)}
                    </span>
                  )}
                </div>

                {/* Produits du vendeur (Nom, Prix, Quantité restante) */}
                <div className="p-4 flex-1 space-y-2.5">
                  {tbl.products.length === 0 ? (
                    <p className="text-xs text-slate-500 italic">Stand prêt — articles en cours de publication.</p>
                  ) : (
                    tbl.products.slice(0, 3).map((prod) => {
                      const remaining =
                        prod.stockQuantity === null
                          ? null
                          : Math.max(0, prod.stockQuantity - (prod.soldQuantity || 0));
                      const soldOut = remaining !== null && remaining <= 0;
                      return (
                        <div
                          key={prod.id}
                          className="flex items-center justify-between gap-2.5 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-100 dark:border-slate-700"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            {prod.photoUrl ? (
                              <img
                                src={prod.photoUrl}
                                alt={prod.name}
                                className="w-11 h-11 rounded-xl object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-11 h-11 rounded-xl bg-slate-200 flex items-center justify-center shrink-0">
                                <ShoppingBag className="w-4 h-4 text-slate-500" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-xs text-[#071A3E] dark:text-white truncate">{prod.name}</p>
                              <p className="text-xs font-black text-[#008C79]">
                                {prod.priceCdf.toLocaleString('fr-FR')} CDF
                              </p>
                              {prod.stockQuantity !== null && (
                                <p className={`text-[10px] font-bold ${soldOut ? 'text-red-600' : 'text-slate-500'}`}>
                                  {soldOut
                                    ? 'Quantité vide / Épuisé'
                                    : `${prod.soldQuantity || 0} payés, ${remaining} restants`}
                                </p>
                              )}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={soldOut}
                            onClick={() => {
                              setViewingTable(tbl);
                              setCheckoutProduct(prod);
                              setCheckoutQty(1);
                              setCheckoutErr(null);
                              setPaidOrderReceipt(null);
                            }}
                            className={`px-3 py-1.5 rounded-xl text-[11px] font-black shrink-0 ${
                              soldOut
                                ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                                : 'bg-[#FFC107] hover:bg-amber-300 text-[#071A3E]'
                            }`}
                          >
                            {soldOut ? 'Épuisé' : 'Commander'}
                          </button>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Pied de carte : Ouvrir Profil Vendeur + Regarder le Live */}
                <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setViewingTable(tbl);
                      setCheckoutProduct(null);
                      setPaidOrderReceipt(null);
                    }}
                    className="flex-1 py-2.5 rounded-2xl bg-[#071A3E] hover:bg-[#0B2A5B] text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5"
                  >
                    <Store className="w-3.5 h-3.5" />
                    <span>Voir Profil Vendeur ({tbl.products.length})</span>
                  </button>
                  {isLive && (
                    <button
                      type="button"
                      onClick={() => setLiveModalState({ mode: 'VIEWER', table: tbl })}
                      className="px-3.5 py-2.5 rounded-2xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs inline-flex items-center gap-1.5"
                    >
                      <Radio className="w-3.5 h-3.5" />
                      <span>Regarder</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* MES COMMANDES & CODES DE RETRAIT CLIENT */}
      {myOrders.length > 0 && (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white flex items-center gap-2">
            <FileText className="w-4 h-4 text-[#00C2A8]" />
            Mes Commandes, Codes & Factures Ciel Ouvert
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {myOrders.map((ord) => (
              <div
                key={ord.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between gap-3"
              >
                <div className="space-y-0.5">
                  <p className="font-extrabold text-xs">
                    {ord.productName} × {ord.quantity} · {ord.sellerName} ({ord.tableNumber})
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Payé : <strong>{ord.totalAmountCdf.toLocaleString('fr-FR')} CDF</strong> · Facture {ord.invoiceNumber}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="inline-block px-3 py-1 rounded-xl bg-[#071A3E] text-[#FFC107] font-mono font-black text-xs">
                    {ord.pickupCode}
                  </span>
                  <p className="text-[10px] font-bold text-slate-500 mt-0.5">
                    {ord.codeStatus === 'UTILISÉ' ? 'Retiré (Utilisé)' : 'Code valide'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL RÉSERVER UNE TABLE = DEVENIR VENDEUR (CARTE ÉLECTEUR + VRAIE PHOTO + CONDITIONS OBLIGATOIRES + PAIEMENT) */}
      {showReserveModal && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleSubmitReserveTable}
            className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl p-5 sm:p-6 shadow-2xl space-y-4 my-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                Réserver une Table = Devenir Vendeur
              </h3>
              <button
                type="button"
                onClick={() => setShowReserveModal(false)}
                aria-label="Fermer"
                className="p-2 -mr-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Choix de la formule */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {formulas.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setResFormulaId(f.id)}
                  className={`p-2.5 rounded-2xl border text-left transition-all ${
                    resFormulaId === f.id
                      ? 'border-[#00C2A8] bg-[#00C2A8]/10 ring-2 ring-[#00C2A8]'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <p className="font-black text-sm">{f.id}</p>
                  <p className="text-[11px] font-bold text-[#008C79]">
                    {isBoss ? '0 FC' : `${f.priceUsd}$`}
                  </p>
                  <p className="text-[10px] text-slate-500">
                    {f.maxPhotos} ph · {f.maxVideos} vid
                  </p>
                </button>
              ))}
            </div>

            {resFormulaId === '24H' && (
              <label className="block text-xs font-bold space-y-1">
                <span>Nombre de jours (Formule 24H programmée × jours)</span>
                <input
                  type="number"
                  min={1}
                  max={30}
                  value={resDurationDays}
                  onChange={(e) => setResDurationDays(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900 bg-white"
                />
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={resName}
                onChange={(e) => setResName(e.target.value)}
                placeholder="Nom complet / Boutique *"
                required
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-900 bg-white"
              />
              <input
                type="tel"
                value={resPhone}
                onChange={(e) => setResPhone(e.target.value)}
                placeholder="Téléphone WhatsApp *"
                required
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-900 bg-white"
              />
              <input
                type="text"
                value={resProvince}
                onChange={(e) => setResProvince(e.target.value)}
                placeholder="Province (ex: Kinshasa)"
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-900 bg-white"
              />
              <input
                type="text"
                value={resCommune}
                onChange={(e) => setResCommune(e.target.value)}
                placeholder="Commune (ex: Gombe)"
                className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-900 bg-white"
              />
              <input
                type="text"
                value={resVoterRef}
                onChange={(e) => setResVoterRef(e.target.value)}
                placeholder="Référence Carte d'Électeur (obligatoire) *"
                required
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2.5 text-xs text-slate-900 bg-white"
              />
            </div>

            {/* Vraie photo appareil photo obligatoire (Anti-IA) */}
            <div className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-3 space-y-2">
              <p className="text-xs font-extrabold">
                Vraie photo prise avec l’appareil photo (Anti-arnaque, pas d’image IA) *
              </p>
              <div className="flex flex-wrap items-center gap-2">
                {resPhotoUrl && (
                  <img src={resPhotoUrl} alt="Vendeur" className="w-12 h-12 rounded-xl object-cover border" />
                )}
                <label className="px-3 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-3.5 h-3.5 text-[#00C2A8]" />
                  <span>Prendre une photo</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) {
                        void handleValidateAndUploadPhoto(
                          f,
                          (url, fn) => {
                            setResPhotoUrl(url);
                            setResPhotoName(fn);
                            setResError(null);
                          },
                          (msg) => setResError(msg)
                        );
                      }
                    }}
                  />
                </label>
                <label className="px-3 py-2 rounded-xl bg-white border border-slate-300 text-slate-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8]" />
                  <span>Galerie</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) {
                        void handleValidateAndUploadPhoto(
                          f,
                          (url, fn) => {
                            setResPhotoUrl(url);
                            setResPhotoName(fn);
                            setResError(null);
                          },
                          (msg) => setResError(msg)
                        );
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {/* Paiement (0 FC si Compte Moteur) */}
            {!isBoss ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <select
                  value={resOperator}
                  onChange={(e) => setResOperator(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs bg-white text-slate-900"
                >
                  <option value="M-Pesa">M-Pesa (+243 821 338 794)</option>
                  <option value="Airtel Money">Airtel Money</option>
                  <option value="Orange Money">Orange Money</option>
                  <option value="Afrimoney">Afrimoney</option>
                </select>
                <input
                  type="text"
                  value={resTxRef}
                  onChange={(e) => setResTxRef(e.target.value)}
                  placeholder={`Réf paiement (${
                    selectedFormulaObj ? selectedFormulaObj.priceUsd * (resFormulaId === '24H' ? resDurationDays : 1) : 5
                  }$)`}
                  required
                  className="rounded-xl border border-slate-300 px-3 py-2.5 text-xs bg-white text-slate-900"
                />
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-extrabold">
                Compte Moteur reconnu : Réservation GRATUITE (0 FC / 0 $)
              </div>
            )}

            {/* Case Conditions obligatoires AVANT paiement */}
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-amber-50 border border-amber-300 text-xs text-amber-950 font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={resConditionsAccepted}
                onChange={(e) => setResConditionsAccepted(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#071A3E]"
              />
              <span>
                J’ai lu et j’accepte obligatoirement les <strong>Conditions NAYOpro / ADEM</strong> avant paiement
                (vraie photo, carte d’électeur, quotas de formule et respect des clients).
              </span>
            </label>

            {resError && (
              <div className="space-y-2 rounded-xl bg-red-50 border border-red-200 p-3">
                <p className="text-xs font-bold text-red-600">{resError}</p>
                {resNeedsReauth && (
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="w-full py-2 px-3 rounded-xl bg-[#071A3E] text-[#FFC107] font-black text-xs"
                  >
                    Se reconnecter sans perdre mes informations
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={resBusy}
              className="w-full py-3 rounded-2xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] font-black text-sm"
            >
              {resBusy
                ? 'Activation de votre Table Vendeur...'
                : isBoss
                  ? 'Activer la Table Vendeur (0 FC)'
                  : 'Payer & Devenir Vendeur maintenant'}
            </button>
          </form>
        </div>
      )}

      {/* MODAL PROFIL VENDEUR FACILE + COMMANDE/PAIEMENT + CODE & FACTURE AUTOMATIQUE */}
      {viewingTable && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 w-full max-w-2xl rounded-3xl p-5 sm:p-6 shadow-2xl space-y-5 my-auto">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src={viewingTable.sellerPhotoUrl}
                  alt={viewingTable.sellerName}
                  className="w-14 h-14 rounded-2xl object-cover border-2 border-[#00C2A8]"
                />
                <div>
                  <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white flex items-center gap-1.5">
                    {viewingTable.sellerName}
                    <BadgeCheck className="w-4 h-4 text-[#00C2A8]" />
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Table {viewingTable.tableNumber} · {viewingTable.commune} · Temps restant :{' '}
                    {formatRemainingTableTime(viewingTable.expiresAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setViewingTable(null)}
                aria-label="Fermer"
                className="p-2 -mr-1 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Reçu officiel après paiement : Code Unique + Facture */}
            {paidOrderReceipt ? (
              <div className="bg-emerald-50 border-2 border-emerald-400 rounded-2xl p-5 space-y-3 text-emerald-950">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-base flex items-center gap-2">
                    <PackageCheck className="w-5 h-5 text-emerald-600" />
                    Paiement Confirmé · Code & Facture Officielle
                  </h4>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-3 py-1.5 rounded-xl bg-white border border-emerald-300 text-xs font-extrabold inline-flex items-center gap-1"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Imprimer</span>
                  </button>
                </div>
                <div className="bg-white rounded-xl p-4 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 font-bold">CODE DE RETRAIT UNIQUE</p>
                    <p className="text-2xl font-mono font-black text-[#071A3E]">{paidOrderReceipt.order.pickupCode}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      Facture N° <strong>{paidOrderReceipt.invoice.invoiceNumber}</strong> · Stock :{' '}
                      <strong>{paidOrderReceipt.stockSummary}</strong>
                    </p>
                  </div>
                  <div className="text-right text-xs">
                    <p className="font-bold">
                      {paidOrderReceipt.order.productName} × {paidOrderReceipt.order.quantity}
                    </p>
                    <p className="text-base font-black text-emerald-700">
                      {paidOrderReceipt.order.totalAmountCdf.toLocaleString('fr-FR')} CDF
                    </p>
                    <p className="text-[11px] text-slate-500">Réf: {paidOrderReceipt.order.transactionRef}</p>
                  </div>
                </div>
              </div>
            ) : checkoutProduct ? (
              <form onSubmit={handleSubmitOrder} className="bg-slate-50 dark:bg-slate-800/60 rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-black text-sm">Commander : {checkoutProduct.name}</h4>
                  <button
                    type="button"
                    onClick={() => setCheckoutProduct(null)}
                    className="text-xs font-bold text-slate-500 underline"
                  >
                    Retour aux articles
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="text-xs font-bold space-y-1">
                    <span>Quantité</span>
                    <input
                      type="number"
                      min={1}
                      max={
                        checkoutProduct.stockQuantity === null
                          ? 999
                          : Math.max(1, checkoutProduct.stockQuantity - (checkoutProduct.soldQuantity || 0))
                      }
                      value={checkoutQty}
                      onChange={(e) => setCheckoutQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                    />
                  </label>
                  <div className="text-xs font-bold flex flex-col justify-end pb-1">
                    <span>Total à payer :</span>
                    <span className="text-lg font-black text-[#008C79]">
                      {(checkoutProduct.priceCdf * checkoutQty).toLocaleString('fr-FR')} CDF
                    </span>
                  </div>
                  <input
                    type="text"
                    value={checkoutBuyerName}
                    onChange={(e) => setCheckoutBuyerName(e.target.value)}
                    placeholder="Votre nom complet"
                    required
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                  />
                  <input
                    type="tel"
                    value={checkoutBuyerPhone}
                    onChange={(e) => setCheckoutBuyerPhone(e.target.value)}
                    placeholder="Votre téléphone WhatsApp"
                    required
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                  />
                  <select
                    value={checkoutOperator}
                    onChange={(e) => setCheckoutOperator(e.target.value)}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                  >
                    <option value="M-Pesa">M-Pesa</option>
                    <option value="Airtel Money">Airtel Money</option>
                    <option value="Orange Money">Orange Money</option>
                    <option value="Afrimoney">Afrimoney</option>
                  </select>
                  <input
                    type="text"
                    value={checkoutRef}
                    onChange={(e) => setCheckoutRef(e.target.value)}
                    placeholder="Référence paiement (optionnel)"
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white text-slate-900"
                  />
                </div>
                {checkoutErr && <p className="text-xs font-bold text-red-600">{checkoutErr}</p>}
                <button
                  type="submit"
                  disabled={checkoutBusy}
                  className="w-full py-3 rounded-2xl bg-[#00C2A8] text-[#071A3E] font-black text-sm"
                >
                  {checkoutBusy ? 'Génération Code & Facture...' : 'Payer en ligne & Recevoir Code + Facture'}
                </button>
              </form>
            ) : (
              <div className="space-y-3">
                <h4 className="font-bold text-sm">Marchandises disponibles sur {viewingTable.tableNumber}</h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-80 overflow-y-auto">
                  {viewingTable.products.map((prod) => {
                    const remaining =
                      prod.stockQuantity === null
                        ? null
                        : Math.max(0, prod.stockQuantity - (prod.soldQuantity || 0));
                    const soldOut = remaining !== null && remaining <= 0;
                    return (
                      <div
                        key={prod.id}
                        className="border border-slate-200 dark:border-slate-700 rounded-2xl p-3 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start gap-2.5">
                          {prod.photoUrl && (
                            <img src={prod.photoUrl} alt={prod.name} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                          )}
                          <div>
                            <p className="font-extrabold text-xs">{prod.name}</p>
                            <p className="text-sm font-black text-[#008C79]">
                              {prod.priceCdf.toLocaleString('fr-FR')} CDF
                            </p>
                            {prod.stockQuantity !== null && (
                              <p className={`text-[11px] font-bold ${soldOut ? 'text-red-600' : 'text-slate-500'}`}>
                                {soldOut
                                  ? 'Quantité vide / Épuisé'
                                  : `${prod.soldQuantity || 0} payés, ${remaining} restants`}
                              </p>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={soldOut}
                          onClick={() => {
                            setCheckoutProduct(prod);
                            setCheckoutQty(1);
                            setCheckoutErr(null);
                          }}
                          className={`w-full py-2 rounded-xl text-xs font-black ${
                            soldOut
                              ? 'bg-slate-200 text-slate-400 cursor-not-allowed'
                              : 'bg-[#FFC107] text-[#071A3E]'
                          }`}
                        >
                          {soldOut ? 'Quantité vide' : 'Choisir quantité & Payer'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL LIVE TIKTOK-STYLE RÉEL */}
      {liveModalState && (
        <CielOuvertLiveModal
          mode={liveModalState.mode}
          table={liveModalState.table}
          currentUser={currentUser}
          onClose={() => {
            setLiveModalState(null);
            void loadState();
          }}
          onBuyProduct={(tbl, prod) => {
            setLiveModalState(null);
            setViewingTable(tbl);
            setCheckoutProduct(prod);
            setCheckoutQty(1);
          }}
          onUpgradeFormulaNeeded={() => {
            setLiveModalState(null);
            setResFormulaId('6H');
            setShowReserveModal(true);
          }}
          onStatsUpdated={() => void loadState()}
        />
      )}

      {/* LIVE LOBBY MODAL (Liste de tous les lives en cours) */}
      {showLiveLobbyModal && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 shadow-2xl border border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white flex items-center gap-2">
                <Radio className="w-5 h-5 text-rose-600 animate-pulse" />
                Lives Ciel Ouvert en cours ({liveSessions.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowLiveLobbyModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-96 overflow-y-auto space-y-3 pr-1">
              {liveSessions.length === 0 ? (
                <p className="text-sm text-slate-500 dark:text-slate-400 text-center py-8">
                  Aucun live vidéo en cours pour le moment.
                </p>
              ) : (
                liveSessions.map((ls) => {
                  const tblObj = tables.find((t) => t.id === ls.tableId);
                  return (
                    <div
                      key={ls.tableId}
                      className="bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3">
                        <img
                          src={ls.sellerPhotoUrl}
                          alt={ls.sellerName}
                          className="w-12 h-12 rounded-full object-cover border-2 border-rose-500"
                        />
                        <div>
                          <p className="font-black text-sm text-[#071A3E] dark:text-white">{ls.sellerName}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {ls.tableNumber} · {ls.title}
                          </p>
                          <p className="text-[11px] text-cyan-600 dark:text-cyan-400 font-semibold mt-0.5">
                            {ls.viewerCount} spectateur(s) · {Math.round(ls.remainingSeconds / 60)} min restantes
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setShowLiveLobbyModal(false);
                          if (tblObj) {
                            setLiveModalState({ mode: 'VIEWER', table: tblObj });
                          }
                        }}
                        className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs shrink-0"
                      >
                        Entrer
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {showSellerLookupModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 w-full max-w-lg shadow-2xl overflow-hidden">
            <div className="p-5 bg-[#071A3E] text-white flex items-center justify-between">
              <div>
                <h3 className="font-black text-base">Retrouver un vendeur (corbeille 3 mois)</h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  Entrez votre code d’achat, de retrait ou numéro de facture pour retrouver le vendeur.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSellerLookupModal(false)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <form onSubmit={handleSellerCodeLookup} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={lookupCodeInput}
                  onChange={(e) => setLookupCodeInput(e.target.value)}
                  placeholder="Ex. code retrait, NAYO-COCMD-... ou facture"
                  className="flex-1 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
                />
                <button
                  type="submit"
                  disabled={lookupBusy}
                  className="px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-xs disabled:opacity-60"
                >
                  {lookupBusy ? 'Recherche...' : 'Rechercher'}
                </button>
              </form>
              {lookupError && (
                <p className="text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 rounded-xl p-3">
                  {lookupError}
                </p>
              )}
              {lookupResult && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-4 space-y-3">
                  <div className="flex items-center gap-3">
                    {lookupResult.seller.photoUrl ? (
                      <img
                        src={lookupResult.seller.photoUrl}
                        alt={lookupResult.seller.name}
                        className="w-14 h-14 rounded-2xl object-cover border border-slate-200"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-[#071A3E] text-[#FFC107] flex items-center justify-center font-black">
                        {lookupResult.seller.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-black text-sm text-[#071A3E] dark:text-white truncate">
                        {lookupResult.seller.name}
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        {lookupResult.seller.tableNumber ? `${lookupResult.seller.tableNumber} · ` : ''}
                        {lookupResult.seller.commune || lookupResult.seller.province}
                      </p>
                      <p className="text-[11px] font-bold text-amber-600 dark:text-amber-400 mt-0.5">
                        {lookupResult.seller.inTrash ? 'Vendeur expiré — conservé en corbeille' : `Statut : ${lookupResult.seller.status}`}
                      </p>
                    </div>
                  </div>
                  <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1 border-t border-slate-200 dark:border-slate-700 pt-2.5">
                    <p><strong>Produit :</strong> {lookupResult.orderSummary.productName} × {lookupResult.orderSummary.quantity}</p>
                    <p><strong>Montant :</strong> {lookupResult.orderSummary.totalAmountCdf.toLocaleString('fr-FR')} CDF ({lookupResult.orderSummary.paymentStatus})</p>
                    {lookupResult.seller.contactPhone && (
                      <p><strong>Contact suivi :</strong> {lookupResult.seller.contactPhone}</p>
                    )}
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 pt-1">{lookupResult.note}</p>
                  </div>
                  {Array.isArray(lookupResult.seller.photos) && lookupResult.seller.photos.length > 0 && (
                    <div className="grid grid-cols-3 gap-2 pt-1">
                      {lookupResult.seller.photos.slice(0, 3).map((ph, idx) => (
                        <img key={idx} src={ph} alt={`Photo ${idx + 1}`} className="w-full h-16 object-cover rounded-xl" />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
