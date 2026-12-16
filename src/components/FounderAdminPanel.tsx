import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  DollarSign,
  Eye,
  FileCheck2,
  FileText,
  Film,
  Lock,
  Megaphone,
  MessageCircle,
  Package,
  Phone,
  Radio,
  RefreshCw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Sparkles,
  Store,
  Trash2,
  Unlock,
  Upload,
  UserCheck,
  Video,
  X,
  ZoomIn,
} from 'lucide-react';
import type { BillboardAd, CvItem, ExpertProfile, MaterialItem } from '../types.ts';
import { formatPubDate, formatWhatsappDisplay, buildCardWhatsappUrl } from '../lib/cardFormat.ts';
import { formatSpaced } from '../lib/currency.tsx';
import { ADMIN_FOUNDER_EMAIL, ensureAdminFirebaseSession, firebaseAuth } from '../lib/firebase.ts';
import {
  deleteBillboardAdOnline,
  deleteCvOnline,
  deleteMaterialOnline,
  deleteProviderOnline,
  fetchOnlineBillboardAds,
  subscribeAllExpertsOnline,
  subscribeAllProduitsMarcheOnline,
  subscribeCvsPaginated,
} from '../lib/firestoreSync.ts';
import { formatViewsCountFr } from '../lib/geoZone.ts';
import { DEFAULT_NAYO_AD_IMAGE } from '../lib/mediaUpload.ts';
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
  type GlobalAdminControls,
  getKycSubmissions,
  saveKycSubmissions,
  activateVendorKycWallet,
  rejectVendorKycDossier,
  getPaymentCaptures,
  savePaymentCaptures,
  validatePaymentCapture,
  rejectPaymentCapture,
  getVendorDebts,
  saveVendorDebts,
  sendDebt3hReminder,
  clearDebtAndUnblock,
  toggleVendorDebtBlock,
  getNayoClaims,
  saveNayoClaims,
  sendCentreSummons,
  resolveClaimAtCentre,
  applyPermanentBanToClaim,
  getCielOuvertSessionState,
  setCielOuvertSessionState,
  getGlobalAdminControls,
  saveGlobalAdminControls,
} from '../lib/adminLiveBridge.ts';

interface FounderAdminPanelProps {
  ads: BillboardAd[];
  onDeleteAd?: (ad: BillboardAd) => void | Promise<void>;
  onDataChanged?: () => void;
}

export type FounderSectionTab =
  | 'kyc'
  | 'captures'
  | 'debts'
  | 'claims'
  | 'ciel-ouvert'
  | 'super-controls'
  | 'videos'
  | 'pubs'
  | 'products'
  | 'cvs'
  | 'experts';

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

export const FounderAdminPanel: React.FC<FounderAdminPanelProps> = ({
  ads,
  onDeleteAd,
  onDataChanged,
}) => {
  const [products, setProducts] = useState<MaterialItem[]>([]);
  const [cvs, setCvs] = useState<CvItem[]>([]);
  const [experts, setExperts] = useState<ExpertProfile[]>([]);
  const [activeTab, setActiveTab] = useState<FounderSectionTab>('kyc');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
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

  // ------------------------------------------------------------------
  // LIVE BRIDGE HOOKS & STATES (5 DEMANDES + CONTRÔLE GLOBAL)
  // ------------------------------------------------------------------
  const [kycList, setKycList] = useState<KycSubmission[]>(() => getKycSubmissions());
  const [paymentCaptures, setPaymentCaptures] = useState<PaymentCapture[]>(() => getPaymentCaptures());
  const [vendorDebts, setVendorDebts] = useState<VendorDebt[]>(() => getVendorDebts());
  const [nayoClaims, setNayoClaims] = useState<NayoClaim[]>(() => getNayoClaims());
  const [cielOuvertState, setCielOuvertState] = useState<CielOuvertSessionState>(() => getCielOuvertSessionState());
  const [controls, setControls] = useState<GlobalAdminControls>(() => getGlobalAdminControls());

  // Image preview modal
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);

  // Rejection modal
  const [rejectModalTarget, setRejectModalTarget] = useState<{ type: 'kyc' | 'capture'; id: string } | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Settle claim modal
  const [resolveClaimTarget, setResolveClaimTarget] = useState<NayoClaim | null>(null);
  const [resolveMatriculeInput, setResolveMatriculeInput] = useState('');
  const [resolveMatriculeError, setResolveMatriculeError] = useState<string | null>(null);

  // Saving controls busy state
  const [savingControls, setSavingControls] = useState(false);

  // Listen to live events across the platform
  useEffect(() => {
    const handleKyc = (e: Event) => setKycList((e as CustomEvent).detail || getKycSubmissions());
    const handleCaps = (e: Event) => setPaymentCaptures((e as CustomEvent).detail || getPaymentCaptures());
    const handleDebts = (e: Event) => setVendorDebts((e as CustomEvent).detail || getVendorDebts());
    const handleClaims = (e: Event) => setNayoClaims((e as CustomEvent).detail || getNayoClaims());
    const handleCo = (e: Event) => setCielOuvertState((e as CustomEvent).detail || getCielOuvertSessionState());
    const handleCtrl = (e: Event) => setControls((e as CustomEvent).detail || getGlobalAdminControls());

    window.addEventListener('nayopro_kyc_updated', handleKyc);
    window.addEventListener('nayopro_captures_updated', handleCaps);
    window.addEventListener('nayopro_debts_updated', handleDebts);
    window.addEventListener('nayopro_claims_updated', handleClaims);
    window.addEventListener('nayopro_ciel_ouvert_updated', handleCo);
    window.addEventListener('nayopro_controls_updated', handleCtrl);

    return () => {
      window.removeEventListener('nayopro_kyc_updated', handleKyc);
      window.removeEventListener('nayopro_captures_updated', handleCaps);
      window.removeEventListener('nayopro_debts_updated', handleDebts);
      window.removeEventListener('nayopro_claims_updated', handleClaims);
      window.removeEventListener('nayopro_ciel_ouvert_updated', handleCo);
      window.removeEventListener('nayopro_controls_updated', handleCtrl);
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

    const pendingKyc = kycList.filter((k) => k.status === 'EN_ATTENTE').length;
    const pendingCaps = paymentCaptures.filter((c) => c.status === 'EN_ATTENTE').length;
    const activeDebtsCount = vendorDebts.filter((d) => d.status !== 'PAYEE').length;
    const openClaimsCount = nayoClaims.filter((c) => c.status === 'OUVERTE' || c.status === 'CONVOQUE_AU_CENTRE').length;

    return {
      views,
      voirClicks,
      whatsappClicks,
      totalAds: ads.length,
      totalVideos: videoAds.length,
      totalProducts: products.length,
      totalCvs: cvs.length,
      totalExperts: experts.length,
      pendingKyc,
      pendingCaps,
      activeDebtsCount,
      openClaimsCount,
    };
  }, [ads, videoAds.length, products.length, cvs.length, experts.length, kycList, paymentCaptures, vendorDebts, nayoClaims]);

  const needle = searchQuery.trim().toLowerCase();

  const matchesSearch = (...parts: Array<string | undefined | null>) => {
    if (!needle) return true;
    return parts.some((p) => String(p || '').toLowerCase().includes(needle));
  };

  const filteredVideos = useMemo(
    () =>
      videoAds.filter((ad) =>
        matchesSearch(ad.title, getAdAuthorName(ad), getAdWhatsapp(ad), ad.description)
      ),
    [videoAds, needle]
  );

  const filteredAds = useMemo(
    () =>
      ads.filter((ad) =>
        matchesSearch(ad.title, getAdAuthorName(ad), getAdWhatsapp(ad), ad.description)
      ),
    [ads, needle]
  );

  const filteredProducts = useMemo(
    () =>
      products.filter((m) =>
        matchesSearch(m.name, m.supplier, m.whatsapp || m.sellerPhone, m.province, m.commune)
      ),
    [products, needle]
  );

  const filteredCvs = useMemo(
    () =>
      cvs.filter((c) => matchesSearch(c.nom, c.metier, c.experience, c.whatsapp, c.ville)),
    [cvs, needle]
  );

  const filteredExperts = useMemo(
    () =>
      experts.filter((e) =>
        matchesSearch(e.name, e.profession, e.whatsapp || e.phone, e.province, e.commune)
      ),
    [experts, needle]
  );

  const filteredKyc = useMemo(
    () =>
      kycList.filter((k) =>
        matchesSearch(k.fullName, k.matricule, k.phone, k.tradeProfession, k.commune)
      ),
    [kycList, needle]
  );

  const filteredCaptures = useMemo(
    () =>
      paymentCaptures.filter((c) =>
        matchesSearch(c.payerName, c.payerPhone, c.targetRef, c.transactionRef, c.operator)
      ),
    [paymentCaptures, needle]
  );

  const filteredDebts = useMemo(
    () =>
      vendorDebts.filter((d) =>
        matchesSearch(d.vendorName, d.vendorPhone, d.vendorMatricule, d.orderNumber)
      ),
    [vendorDebts, needle]
  );

  const filteredClaims = useMemo(
    () =>
      nayoClaims.filter((c) =>
        matchesSearch(c.clientName, c.vendorName, c.vendorMatricule, c.reason)
      ),
    [nayoClaims, needle]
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
      setControls(getGlobalAdminControls());
      onDataChanged?.();
      setFeedbackMsg({ text: 'Toutes les données ont été actualisées en direct.' });
    } catch (err) {
      const raw = err instanceof Error ? err.message : String(err);
      const clean = /^\s*\{/.test(raw) || /insufficient permissions/i.test(raw)
        ? "Action impossible, vérifiez votre connexion ou contactez l'Admin."
        : raw.replace(/^\[[^\]]+\]\s*/, '').trim() || 'Actualisation impossible.';
      setFeedbackMsg({
        text: clean,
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
    kind: 'AD' | 'PRODUCT' | 'CV' | 'EXPERT',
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
        } else {
          await deleteBillboardAdOnline(id);
        }
      } else if (kind === 'PRODUCT') {
        await deleteMaterialOnline(id);
      } else if (kind === 'CV') {
        await deleteCvOnline(id);
      } else if (kind === 'EXPERT') {
        await deleteProviderOnline(id);
      }
      setFeedbackMsg({ text: `Suppression réussie : « ${label} » a été supprimé.` });
      onDataChanged?.();
    } catch (err) {
      const rawMessage = err instanceof Error ? err.message : String(err);
      const cleanMessage = /^\s*\{/.test(rawMessage) || /insufficient permissions/i.test(rawMessage)
        ? "Action impossible, vérifiez votre connexion ou contactez l'Admin."
        : rawMessage.replace(/^\[[^\]]+\]\s*/, '').trim() || "Action impossible, vérifiez votre connexion.";
      setFeedbackMsg({
        text: cleanMessage,
        isError: true,
        needsAuth: !firebaseAuth.currentUser,
      });
    } finally {
      setDeletingKey(null);
    }
  };

  // ------------------------------------------------------------------
  // ACTION HANDLERS (5 DEMANDES ADMIN)
  // ------------------------------------------------------------------

  // 1. Activer Wallet / Numéro officiel
  const handleActivateWallet = (kyc: KycSubmission) => {
    const updated = activateVendorKycWallet(kyc.id);
    setKycList(updated);
    setFeedbackMsg({
      text: `Wallet NAYO PRO activé avec succès pour ${kyc.fullName} ! Numéro officiel lié : ${kyc.phone} (Matricule : ${kyc.matricule}).`,
    });
  };

  // 2. Valider capture de paiement client
  const handleApprovePaymentCapture = (capture: PaymentCapture) => {
    const updated = validatePaymentCapture(capture.id);
    setPaymentCaptures(updated);
    setFeedbackMsg({
      text: `Preuve de paiement de ${capture.amount} ${capture.currency} par ${capture.payerName} (${capture.operator} - ${capture.transactionRef}) validée avec succès !`,
    });
  };

  // Rejet (KYC ou capture)
  const handleConfirmRejection = () => {
    if (!rejectModalTarget) return;
    const reason = rejectionReasonInput.trim() || 'Document non conforme ou illisible.';
    if (rejectModalTarget.type === 'kyc') {
      const updated = rejectVendorKycDossier(rejectModalTarget.id, reason);
      setKycList(updated);
      setFeedbackMsg({ text: `Dossier refusé. Motif transmis : « ${reason} »` });
    } else {
      const updated = rejectPaymentCapture(rejectModalTarget.id, reason);
      setPaymentCaptures(updated);
      setFeedbackMsg({ text: `Capture de paiement rejetée. Motif : « ${reason} »` });
    }
    setRejectModalTarget(null);
    setRejectionReasonInput('');
  };

  // 3. Dette 20% : envoyer rappel 3h & régler
  const handleSendReminder3h = (debt: VendorDebt) => {
    const res = sendDebt3hReminder(debt.id);
    setVendorDebts(res.list);
    setFeedbackMsg({
      text: `Rappel de commission 20% enregistré pour ${debt.vendorName} ! Compteur rappels : ${(debt.reminderCount || 0) + 1}.`,
      actionUrl: res.whatsappUrl,
      actionLabel: 'Envoyer sur WhatsApp',
    });
  };

  const handleSettleDebt = (debt: VendorDebt) => {
    const updated = clearDebtAndUnblock(debt.id);
    setVendorDebts(updated);
    setFeedbackMsg({
      text: `Dette de ${debt.debtUsd} $ réglée pour ${debt.vendorName}. La boutique est active et débloquée !`,
    });
  };

  const handleToggleBlockDebt = (debt: VendorDebt) => {
    const updated = toggleVendorDebtBlock(debt.id, !debt.blocked);
    setVendorDebts(updated);
    setFeedbackMsg({
      text: `Statut boutique modifié : ${debt.vendorName} est désormais ${!debt.blocked ? 'BLOQUÉ' : 'DÉBLOQUÉ'}.`,
    });
  };

  // 4. Réclamation : convocation Centre & Déblocage Matricule
  const handleSendSummons = (claim: NayoClaim) => {
    const res = sendCentreSummons(claim.id);
    setNayoClaims(res.list);
    setFeedbackMsg({
      text: `Convocation officielle prête pour ${claim.vendorName} : passage obligatoire au Centre NAYO PRO sous ${claim.deadlineHours === 72 ? '72h' : '7 jours'}.`,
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
    const updated = resolveClaimAtCentre(resolveClaimTarget.id, input);
    setNayoClaims(updated);
    setFeedbackMsg({
      text: `Litige réglé au Centre NAYO PRO pour ${resolveClaimTarget.vendorName} (Matricule vérifié : ${input}). Compte débloqué !`,
    });
    setResolveClaimTarget(null);
    setResolveMatriculeInput('');
  };

  const handlePermanentBan = (claim: NayoClaim) => {
    if (!window.confirm(`Confirmer le blocage définitif de ${claim.vendorName} suite à 3 réclamations vérifiées ?`)) return;
    const updated = applyPermanentBanToClaim(claim.id);
    setNayoClaims(updated);
    setFeedbackMsg({
      text: `SANCTION APPLIQUÉE : ${claim.vendorName} (${claim.vendorMatricule}) est définitivement bloqué (3 plaintes vérifiées).`,
      isError: true,
    });
  };

  // 5. Ciel Ouvert : toggle LIVE & Tarifs
  const handleToggleCielOuvert = (active: boolean) => {
    const next = setCielOuvertSessionState({ active });
    setCielOuvertState(next);
    setFeedbackMsg({
      text: active
        ? 'MARCHÉ CIEL OUVERT - EN DIRECT ACTIVÉ ! Bande dorée visible et bouton OR activé sur tout le site.'
        : 'Marché Ciel Ouvert fermé (Mode « Ciel Ouvert - Bientôt » en gris).',
    });
  };

  // 6. Super Contrôles : enregistrer et propager
  const handleSaveControlsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingControls(true);
    setFeedbackMsg(null);
    try {
      const saved = await saveGlobalAdminControls(controls);
      setControls(saved);
      setCielOuvertState(getCielOuvertSessionState());
      setFeedbackMsg({
        text: 'CONTRÔLE GLOBAL SYNCHRONISÉ : Tous les tarifs, taux, commissions et messages ont été propagés en direct sur tout le site NAYO PRO !',
      });
    } catch {
      setFeedbackMsg({ text: 'Erreur lors de la sauvegarde.', isError: true });
    } finally {
      setSavingControls(false);
    }
  };

  return (
    <section
      aria-label="ADMIN FONDATEUR - NAYOPRO"
      className="bg-white rounded-3xl border-2 border-[#071A3E] shadow-xl overflow-hidden"
    >
      {/* En-tête ADMIN FONDATEUR - NAYOPRO */}
      <div className="bg-gradient-to-r from-[#071A3E] via-[#0A2558] to-[#071A3E] text-white px-5 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/15">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#FFC107] text-[#071A3E] text-[11px] font-black uppercase tracking-wider">
            <Crown className="w-3.5 h-3.5" />
            <span>CENTRE DE COMMANDE SUPRÊME ADMIN · LE CŒUR DE NAYO PRO</span>
          </div>
          <h2 className="font-display font-black text-xl sm:text-2xl tracking-tight text-white flex items-center gap-2">
            ADMIN FONDATEUR - NAYOPRO
            {cielOuvertState.active && (
              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-[#071A3E] text-[11px] font-black animate-pulse">
                CIEL OUVERT EN DIRECT
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-300">
            Liaison temps réel : Documents KYC · Preuves de paiement · Dettes 20% · Convocations Centre 72h/7j · Marché Ciel Ouvert · Tarifs &amp; Contrôle Global
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => void handleRefreshFounderList()}
            disabled={refreshingList}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingList ? 'animate-spin' : ''}`} />
            <span>[ ACTUALISER TOUT LE SYSTÈME ]</span>
          </button>
          <div className="relative w-full sm:w-64 lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Fouiller : Nom, Matricule, Téléphone, Réf..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/10 border border-white/20 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#00C2A8]"
            />
          </div>
        </div>
      </div>

      {/* KPIS TEMPS RÉEL (10 INDICATEURS CLÉS) */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          {/* 1. Documents KYC */}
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
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">
              {totals.pendingKyc}
            </p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'kyc' ? 'text-slate-300' : 'text-slate-500'}`}>
              En attente d&apos;activation
            </p>
          </button>

          {/* 2. Captures Paiements */}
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
              <span className={activeTab === 'captures' ? 'text-[#FFC107]' : 'text-amber-700'}>2. CAPTURES PAIEMENT</span>
              <Upload className="w-4 h-4" />
            </div>
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">
              {totals.pendingCaps}
            </p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'captures' ? 'text-slate-300' : 'text-slate-500'}`}>
              Reçus Mobile Money reçus
            </p>
          </button>

          {/* 3. Dettes 20% */}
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
              <span className={activeTab === 'debts' ? 'text-red-400' : 'text-red-700'}>3. DETTES 20% &amp; 24H</span>
              <DollarSign className="w-4 h-4" />
            </div>
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">
              {totals.activeDebtsCount}
            </p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'debts' ? 'text-slate-300' : 'text-slate-500'}`}>
              Commissions à recouvrer
            </p>
          </button>

          {/* 4. Réclamations 72h / 7j */}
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
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">
              {totals.openClaimsCount}
            </p>
            <p className={`text-[10px] mt-0.5 ${activeTab === 'claims' ? 'text-slate-300' : 'text-slate-500'}`}>
              Convocations au Centre
            </p>
          </button>

          {/* 5. Ciel Ouvert Live */}
          <button
            type="button"
            onClick={() => setActiveTab('ciel-ouvert')}
            className={`rounded-2xl p-3.5 text-left border transition-all ${
              cielOuvertState.active
                ? 'bg-gradient-to-br from-amber-500 to-amber-600 text-[#071A3E] border-amber-400 shadow-md ring-2 ring-amber-300'
                : activeTab === 'ciel-ouvert'
                  ? 'bg-[#071A3E] text-white border-[#071A3E]'
                  : 'bg-white hover:bg-slate-100 border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between text-[11px] font-black uppercase">
              <span>5. CIEL OUVERT</span>
              <Radio className={`w-4 h-4 ${cielOuvertState.active ? 'animate-pulse' : ''}`} />
            </div>
            <p className="font-mono-num font-black text-lg mt-1 truncate">
              {cielOuvertState.active ? 'EN DIRECT (OR)' : 'Bientôt (Gris)'}
            </p>
            <p className="text-[10px] mt-0.5 opacity-80">
              0% comm. · 3 tables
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
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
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
            </div>
          </div>
        )}
      </div>

      {/* BARRE D'ONGLETS COMPLÈTE : 5 HUBS + SUPER CONTRÔLES + CONTENUS */}
      <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 flex flex-wrap gap-1.5 bg-white">
        {(
          [
            { key: 'kyc', label: `1. KYC Documents (${filteredKyc.length})`, icon: <FileCheck2 className="w-3.5 h-3.5" />, badge: totals.pendingKyc },
            { key: 'captures', label: `2. Captures Paiement (${filteredCaptures.length})`, icon: <Upload className="w-3.5 h-3.5" />, badge: totals.pendingCaps },
            { key: 'debts', label: `3. Dettes 20% & 24h (${filteredDebts.length})`, icon: <DollarSign className="w-3.5 h-3.5" />, badge: totals.activeDebtsCount },
            { key: 'claims', label: `4. Réclamations Centre (${filteredClaims.length})`, icon: <ShieldAlert className="w-3.5 h-3.5" />, badge: totals.openClaimsCount },
            { key: 'ciel-ouvert', label: `5. Marché Ciel Ouvert`, icon: <Radio className="w-3.5 h-3.5 text-amber-500" /> },
            { key: 'super-controls', label: `6. Le Cœur (Contrôle Global)`, icon: <Sliders className="w-3.5 h-3.5 text-[#00C2A8]" /> },
            { key: 'videos', label: `Vidéos exactes (${filteredVideos.length})`, icon: <Video className="w-3.5 h-3.5" /> },
            { key: 'pubs', label: `Toutes les Pubs (${filteredAds.length})`, icon: <Megaphone className="w-3.5 h-3.5" /> },
            { key: 'products', label: `Marché (${filteredProducts.length})`, icon: <Package className="w-3.5 h-3.5" /> },
            { key: 'cvs', label: `CVs (${filteredCvs.length})`, icon: <Briefcase className="w-3.5 h-3.5" /> },
            { key: 'experts', label: `Experts (${filteredExperts.length})`, icon: <UserCheck className="w-3.5 h-3.5" /> },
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
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                activeTab === tab.key ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-red-500 text-white'
              }`}>
                {tab.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* CONTENU DE CHAQUE SECTION EN DIRECT */}
      <div className="p-4 sm:p-5 overflow-x-auto">

        {/* ------------------------------------------------------------- */}
        {/* 1. DOCUMENTS KYC & ACTIVATION DU WALLET OFFICIEL */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'kyc' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-sm text-emerald-950 flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-600" />
                  Validation des Documents &amp; Activation du Numéro Wallet NAYO PRO
                </h3>
                <p className="text-xs text-emerald-800 mt-0.5">
                  Quand un vendeur, expert ou entreprise envoie sa pièce d&apos;identité, adresse et photo : tu vérifies et cliques sur « ACTIVER LE WALLET ». Le système lie officiellement ce numéro à son Matricule. Le client ne peut payer que sur ce numéro certifié.
                </p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Demandeur</th>
                  <th className="py-2.5 px-3">Rôle &amp; Matricule</th>
                  <th className="py-2.5 px-3">Téléphone &amp; Adresse</th>
                  <th className="py-2.5 px-3 text-center">Pièce d&apos;Identité</th>
                  <th className="py-2.5 px-3 text-center">Statut Wallet</th>
                  <th className="py-2.5 pl-3 text-right">Décision Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredKyc.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucun document KYC en attente.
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
                          <span>Voir Pièce ID</span>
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
                            REJETÉ ({kyc.rejectionReason || 'Non lisible'})
                          </span>
                        ) : (
                          <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-extrabold text-[11px]">
                            EN ATTENTE
                          </span>
                        )}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {!kyc.isWalletActivated ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleActivateWallet(kyc)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs inline-flex items-center gap-1 shadow-sm"
                            >
                              <ShieldCheck className="w-3.5 h-3.5" />
                              <span>ACTIVER WALLET</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectModalTarget({ type: 'kyc', id: kyc.id });
                                setRejectionReasonInput('Photo de la pièce d’identité illisible, merci de renvoyer une photo nette.');
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-700 font-bold text-xs"
                            >
                              Refuser
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] font-bold text-emerald-700">
                            Numéro actif : {kyc.phone}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* 2. CAPTURES & PREUVES DE PAIEMENT CLIENTS */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'captures' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-sm text-amber-950 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-amber-600" />
                  Preuves &amp; Captures d&apos;Écran de Paiement Reçues
                </h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  Quand un client paye un vendeur ou quand un vendeur paye sa dette de 20% ou sa Table Ciel Ouvert par Mobile Money : la capture apparaît ici. Tu vérifies la date, le montant, la référence, et tu valides en 1 clic.
                </p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Date &amp; Client</th>
                  <th className="py-2.5 px-3">Destination / Facture</th>
                  <th className="py-2.5 px-3">Montant &amp; Opérateur</th>
                  <th className="py-2.5 px-3">Réf Mobile Money</th>
                  <th className="py-2.5 px-3 text-center">Capture d&apos;écran</th>
                  <th className="py-2.5 pl-3 text-right">Validation</th>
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
                        <p className="font-mono-num font-black text-sm text-[#071A3E]">
                          {cap.amount} {cap.currency}
                        </p>
                        <p className="text-[10px] font-bold text-indigo-700">{cap.operator}</p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap font-mono-num font-bold text-slate-700">
                        {cap.transactionRef}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setPreviewImageUrl(cap.screenshotUrl)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] text-[11px] font-bold hover:bg-[#0d2a63]"
                        >
                          <ZoomIn className="w-3.5 h-3.5" />
                          <span>Voir la Capture</span>
                        </button>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        {cap.status === 'VALIDE' ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900 font-extrabold text-[11px]">
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                            VALIDÉ PAR ADMIN
                          </span>
                        ) : cap.status === 'REJETE' ? (
                          <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-900 font-extrabold text-[11px]">
                            REJETÉ ({cap.rejectionReason})
                          </span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleApprovePaymentCapture(cap)}
                              className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs shadow-sm"
                            >
                              VALIDER PAIEMENT
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejectModalTarget({ type: 'capture', id: cap.id });
                                setRejectionReasonInput('Référence de paiement non trouvée ou montant inexact.');
                              }}
                              className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-700 font-bold text-xs"
                            >
                              Rejeter
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* 3. DETTES 20% & BLOCAGES 24H */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'debts' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-sm text-red-950 flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-red-600" />
                  Commission NAYO PRO 20% Obligatoire · Rappels 3h · Blocage Auto 24h
                </h3>
                <p className="text-xs text-red-800 mt-0.5">
                  Sur chaque facture payée par NAYO PRO, la plateforme prélève 20%. Le vendeur dispose de 24h pour reverser les 20%. Des rappels sont envoyés toutes les 3h. Si le délai est dépassé, le système bloque la boutique automatiquement.
                </p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Vendeur &amp; Matricule</th>
                  <th className="py-2.5 px-3">Facture &amp; Vente</th>
                  <th className="py-2.5 px-3">Dette 20% NAYO PRO</th>
                  <th className="py-2.5 px-3">Temps Écoulé / Blocage</th>
                  <th className="py-2.5 px-3 text-center">Rappels (3h)</th>
                  <th className="py-2.5 pl-3 text-right">Actions Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDebts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucune dette enregistrée actuellement.
                    </td>
                  </tr>
                ) : (
                  filteredDebts.map((debt) => {
                    const hoursLeft = Math.max(0, 24 - debt.hoursElapsed);
                    return (
                      <tr key={debt.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <p className="font-black text-[#071A3E]">{debt.vendorName}</p>
                          <p className="text-[10px] text-slate-500 font-mono-num">{debt.vendorMatricule} · {debt.vendorPhone}</p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-800">{debt.orderNumber}</span>
                          <p className="text-[10px] text-slate-500">Vente : {debt.saleAmountUsd} $</p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <p className="font-mono-num font-black text-base text-red-700">
                            {debt.debtUsd} $
                          </p>
                          <p className="text-[10px] text-slate-500">20% de la vente</p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {debt.status === 'PAYEE' ? (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-[10px]">
                              RÉGLÉE ✓
                            </span>
                          ) : debt.hoursElapsed >= 24 || debt.blocked ? (
                            <span className="px-2 py-0.5 rounded-full bg-red-600 text-white font-black text-[10px] animate-pulse">
                              BLOQUÉ AUTO (24H DÉPASSÉES)
                            </span>
                          ) : (
                            <div>
                              <p className="font-bold text-amber-700 text-[11px]">{debt.hoursElapsed}h écoulées</p>
                              <p className="text-[10px] text-slate-500">Reste {hoursLeft}h avant blocage</p>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap font-mono-num font-bold text-slate-700">
                          {debt.reminderCount} rappel(s)
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {debt.status !== 'PAYEE' && (
                              <button
                                type="button"
                                onClick={() => handleSendReminder3h(debt)}
                                className="px-2.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#071A3E] font-black text-[11px] inline-flex items-center gap-1 shadow-sm"
                              >
                                <Send className="w-3 h-3" />
                                <span>Rappel 3h</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSettleDebt(debt)}
                              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] shadow-sm"
                            >
                              Valider &amp; Débloquer
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleBlockDebt(debt)}
                              className={`px-2 py-1.5 rounded-xl text-[11px] font-bold ${
                                debt.blocked ? 'bg-indigo-600 text-white' : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {debt.blocked ? 'Débloquer' : 'Bloquer'}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* 4. RÉCLAMATIONS & CONVOCATIONS AU CENTRE NAYO PRO (72h / 7 jours) */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'claims' && (
          <div className="space-y-4">
            <div className="p-4 rounded-2xl bg-indigo-50/70 border border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-extrabold text-sm text-indigo-950 flex items-center gap-2">
                  <ShieldAlert className="w-4 h-4 text-indigo-600" />
                  Réclamations Clients · Convocations au Centre NAYO PRO · Règle des 3 Plaintes
                </h3>
                <p className="text-xs text-indigo-800 mt-0.5">
                  Dès 1 réclamation : message auto « Tu as une réclamation. Tu dois passer au Centre NAYO PRO pour régler. » Délais : 72h (petites réclamations) ou 7 jours (grosses). Sans passage au Centre, blocage automatique. Après 3 plaintes vérifiées : blocage définitif.
                </p>
              </div>
            </div>

            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Client Plaignant</th>
                  <th className="py-2.5 px-3">Vendeur / Expert Visé</th>
                  <th className="py-2.5 px-3">Motif &amp; Gravité</th>
                  <th className="py-2.5 px-3">Délai Convocation</th>
                  <th className="py-2.5 px-3 text-center">Plaintes (Max 3)</th>
                  <th className="py-2.5 pl-3 text-right">Actions Centre Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClaims.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      Aucune réclamation enregistrée.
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
                        <p className="font-bold text-slate-800 line-clamp-2 max-w-[240px]">{claim.reason}</p>
                        <span className={`inline-block mt-0.5 px-2 py-0.2 rounded text-[9.5px] font-black ${
                          claim.severity === 'PETITE' ? 'bg-amber-100 text-amber-900' : 'bg-red-100 text-red-900'
                        }`}>
                          {claim.severity === 'PETITE' ? 'PETITE (DÉLAI 72H)' : 'GROSSE (DÉLAI 7 JOURS)'}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {claim.status === 'RESOLUE' ? (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold text-[10px]">
                            RÉSOLUE AU CENTRE ✓
                          </span>
                        ) : claim.status === 'BAN_DEFINITIF' ? (
                          <span className="px-2 py-0.5 rounded-full bg-black text-red-400 font-black text-[10px]">
                            BLOQUÉ DÉFINITIF
                          </span>
                        ) : claim.hoursElapsed >= claim.deadlineHours || claim.status === 'BLOQUEE_AUTO' ? (
                          <span className="px-2 py-0.5 rounded-full bg-red-600 text-white font-black text-[10px] animate-pulse">
                            BLOQUÉ AUTO (NON COMPARU)
                          </span>
                        ) : (
                          <div>
                            <p className="font-bold text-slate-700">{claim.hoursElapsed}h écoulées</p>
                            <p className="text-[10px] text-amber-800">Délai {claim.deadlineHours}h</p>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap font-mono-num font-black">
                        <span className={`px-2 py-0.5 rounded-full text-[11px] ${
                          claim.strikesCount >= 3 ? 'bg-red-600 text-white' : 'bg-slate-100 text-slate-800'
                        }`}>
                          {claim.strikesCount} / 3
                        </span>
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {claim.status !== 'RESOLUE' && claim.status !== 'BAN_DEFINITIF' && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleSendSummons(claim)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-black text-[11px] inline-flex items-center gap-1 shadow-sm"
                              >
                                <Send className="w-3 h-3" />
                                <span>Convoquer</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setResolveClaimTarget(claim);
                                  setResolveMatriculeInput(claim.vendorMatricule);
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-black text-[11px] shadow-sm"
                              >
                                Passage au Centre &amp; Débloquer
                              </button>
                            </>
                          )}
                          {claim.strikesCount >= 2 && claim.status !== 'BAN_DEFINITIF' && (
                            <button
                              type="button"
                              onClick={() => handlePermanentBan(claim)}
                              className="px-2 py-1.5 rounded-xl bg-red-800 text-white font-black text-[10px]"
                            >
                              Ban 3e plainte
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* 5. MARCHÉ CIEL OUVERT & RÉSERVATIONS DE TABLES */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'ciel-ouvert' && (
          <div className="space-y-6">
            {/* Grand panneau Switch LIVE Ciel Ouvert */}
            <div className={`p-6 rounded-3xl border-2 transition-all shadow-md ${
              cielOuvertState.active
                ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 border-amber-300 text-[#071A3E]'
                : 'bg-slate-100 border-slate-300 text-slate-800'
            }`}>
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#071A3E] text-[#FFC107] text-xs font-black uppercase">
                    <Radio className={`w-3.5 h-3.5 ${cielOuvertState.active ? 'animate-pulse' : ''}`} />
                    <span>MARCHÉ CIEL OUVERT - COMMUTATEUR MAÎTRE</span>
                  </div>
                  <h3 className="font-display font-black text-2xl tracking-tight">
                    {cielOuvertState.active
                      ? 'MARCHÉ CIEL OUVERT - EN DIRECT (OR)'
                      : 'Ciel Ouvert - Bientôt (Gris)'}
                  </h3>
                  <p className="text-xs font-semibold max-w-xl">
                    {cielOuvertState.active
                      ? 'Le Marché Ciel Ouvert est actuellement EN DIRECT. La bande dorée tourne en haut de l’accueil et le bouton Ciel Ouvert est illuminé en OR.'
                      : 'Le marché est actuellement FERMÉ. Les utilisateurs voient « Ciel Ouvert - Bientôt » en gris.'}
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleToggleCielOuvert(!cielOuvertState.active)}
                    className={`px-6 py-3.5 rounded-2xl text-sm font-black shadow-lg transition-transform active:scale-95 ${
                      cielOuvertState.active
                        ? 'bg-[#071A3E] text-white hover:bg-slate-900'
                        : 'bg-amber-500 hover:bg-amber-400 text-[#071A3E] ring-2 ring-amber-300'
                    }`}
                  >
                    {cielOuvertState.active
                      ? 'FERMER LE MARCHÉ (DÉSACTIVER)'
                      : 'ACTIVER EN DIRECT MAINTENANT (OR)'}
                  </button>
                </div>
              </div>
            </div>

            {/* Tarifs des 3 Tables Ciel Ouvert */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-3">
              <h4 className="font-display font-extrabold text-sm text-[#071A3E] flex items-center gap-2">
                <Store className="w-4 h-4 text-amber-600" />
                Tarifs Officiels des 3 Tables Ciel Ouvert (0% Commission de Vente)
              </h4>
              <p className="text-xs text-slate-500">
                NAYO PRO ne prélève aucune commission sur les ventes au Marché Ciel Ouvert (0%). Seule la location de la table est payante.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-black text-slate-700 uppercase">Table 2 Heures</p>
                  <p className="font-mono-num font-black text-2xl text-[#071A3E] mt-1">{cielOuvertState.tablePrices.table2h} $</p>
                  <p className="text-[10px] text-slate-500">Idéal vente flash live</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-black text-slate-700 uppercase">Table Demi-Journée</p>
                  <p className="font-mono-num font-black text-2xl text-[#071A3E] mt-1">{cielOuvertState.tablePrices.tableHalfDay} $</p>
                  <p className="text-[10px] text-slate-500">Matinée ou Après-midi</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-xs font-black text-slate-700 uppercase">Table 1 Journée Entière</p>
                  <p className="font-mono-num font-black text-2xl text-[#071A3E] mt-1">{cielOuvertState.tablePrices.table1Day} $</p>
                  <p className="text-[10px] text-slate-500">Visibilité maximale continue</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* 6. LE CŒUR - CONTRÔLE GLOBAL DU SITE (PRIX, TAUX, CONDITIONS) */}
        {/* ------------------------------------------------------------- */}
        {activeTab === 'super-controls' && (
          <form onSubmit={handleSaveControlsSubmit} className="space-y-6">
            <div className="p-4 rounded-2xl bg-[#071A3E] text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="font-display font-black text-base text-[#FFC107] flex items-center gap-2">
                  <Sliders className="w-5 h-5 text-[#00C2A8]" />
                  Centre de Contrôle Global NAYO PRO
                </h3>
                <p className="text-xs text-slate-300 mt-0.5">
                  « Moi l&apos;Administrateur, je contrôle tout, je vois tout, je modifie tout. Je change ici, ça change partout, tout de suite. Mon compte c&apos;est le COEUR. »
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
              {/* Tarifs Abonnements en CDF */}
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

              {/* Tarifs Tables Ciel Ouvert & Taux de Change */}
              <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
                <h4 className="font-display font-extrabold text-sm text-[#071A3E] border-b pb-2">
                  Tarifs Tables Ciel Ouvert ($) &amp; Taux de Change
                </h4>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Table 2h ($)</label>
                    <input
                      type="number"
                      value={controls.cielOuvertPrice2hUsd}
                      onChange={(e) => setControls({ ...controls, cielOuvertPrice2hUsd: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Table 1/2 Jour ($)</label>
                    <input
                      type="number"
                      value={controls.cielOuvertPriceHalfDayUsd}
                      onChange={(e) => setControls({ ...controls, cielOuvertPriceHalfDayUsd: Number(e.target.value) })}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 font-mono-num font-bold text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 mb-1">Table 1 Jour ($)</label>
                    <input
                      type="number"
                      value={controls.cielOuvertPrice1DayUsd}
                      onChange={(e) => setControls({ ...controls, cielOuvertPrice1DayUsd: Number(e.target.value) })}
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

            {/* Modèles de Message & Notices */}
            <div className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm space-y-4">
              <h4 className="font-display font-extrabold text-sm text-[#071A3E] border-b pb-2">
                Messages Automatiques &amp; Textes de Protection NAYO PRO
              </h4>
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Modèle de Rappel Automatique de Dette 20% (envoyé aux vendeurs)
                  </label>
                  <textarea
                    rows={2}
                    value={controls.reminderNoticeTemplate}
                    onChange={(e) => setControls({ ...controls, reminderNoticeTemplate: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Notice de Protection &amp; Paiement (affichée en gros sur le site)
                  </label>
                  <textarea
                    rows={2}
                    value={controls.protectionNoticeText}
                    onChange={(e) => setControls({ ...controls, protectionNoticeText: e.target.value })}
                    className="w-full p-3 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingControls}
                className="px-6 py-3 rounded-2xl bg-[#071A3E] hover:bg-slate-900 text-[#FFC107] font-black text-sm shadow-xl flex items-center gap-2 disabled:opacity-60"
              >
                <Sparkles className="w-4 h-4 text-[#00C2A8]" />
                <span>ENREGISTRER &amp; METTRE À JOUR TOUT LE SITE IMMÉDIATEMENT</span>
              </button>
            </div>
          </form>
        )}

        {/* ------------------------------------------------------------- */}
        {/* LES 5 ONGLETS ORIGINAUX (VIDÉOS, PUBS, PRODUITS, CVS, EXPERTS) */}
        {/* ------------------------------------------------------------- */}
        {(activeTab === 'videos' || activeTab === 'pubs') && (() => {
          const list = activeTab === 'videos' ? filteredVideos : filteredAds;
          return (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Vidéo / Publicité</th>
                  <th className="py-2.5 px-3">Publié par</th>
                  <th className="py-2.5 px-3">Date &amp; WhatsApp</th>
                  <th className="py-2.5 px-3 text-center">Vues Exactes</th>
                  <th className="py-2.5 px-3 text-center">WhatsApp / VOIR</th>
                  <th className="py-2.5 pl-3 text-right">Supprimer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      {activeTab === 'videos'
                        ? 'Aucune vidéo publiée pour le moment.'
                        : 'Aucune publicité enregistrée pour le moment.'}
                    </td>
                  </tr>
                ) : (
                  list.map((ad) => {
                    const exactViews = getAdExactViews(ad);
                    const waClicks = getAdExactWhatsappClicks(ad);
                    const voirClicks = getAdExactVoirClicks(ad);
                    const waRaw = getAdWhatsapp(ad);
                    const hasVideo = isVideoBillboardAd(ad);
                    const key = `AD:${ad.id}`;
                    const confirming = confirmDeleteKey === key;
                    const busy = deletingKey === key;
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
                              <p className="font-black text-[#071A3E] truncate max-w-[220px]">
                                {ad.title || 'Sans titre'}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px]">
                                {hasVideo ? (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-black">
                                    VIDÉO
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                                    PHOTO
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded font-bold ${
                                    ad.status === 'ACTIVE'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {ad.status || 'ACTIVE'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-extrabold text-slate-800 whitespace-nowrap">
                          {getAdAuthorName(ad)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                          <div>{formatExactDate(ad.createdAt)}</div>
                          {waRaw && (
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
                        <td className="py-3 px-3 text-center whitespace-nowrap font-mono-num font-black text-[#071A3E] text-sm tabular-nums">
                          {formatSpaced(exactViews)}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap text-[11px] font-bold text-slate-700 tabular-nums">
                          <span className="text-emerald-700">{formatSpaced(waClicks)} WA</span>
                          <span className="text-slate-400 mx-1">/</span>
                          <span className="text-indigo-700">{formatSpaced(voirClicks)} VOIR</span>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmDelete('AD', ad.id, ad.title, ad)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black ${
                              confirming
                                ? 'bg-red-800 text-white ring-2 ring-red-300'
                                : 'bg-red-600 hover:bg-red-700 text-white'
                            } disabled:opacity-50`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          );
        })()}

        {activeTab === 'products' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                <th className="py-2.5 pr-3">Produit</th>
                <th className="py-2.5 px-3">Vendeur / Dépôt</th>
                <th className="py-2.5 px-3">Prix</th>
                <th className="py-2.5 px-3">Date &amp; Ville</th>
                <th className="py-2.5 px-3">WhatsApp</th>
                <th className="py-2.5 pl-3 text-right">Supprimer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Aucun produit enregistré dans le Marché.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((p) => {
                  const key = `PRODUCT:${p.id}`;
                  const confirming = confirmDeleteKey === key;
                  const busy = deletingKey === key;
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
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDelete('PRODUCT', p.id, p.name)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black ${
                            confirming
                              ? 'bg-red-800 text-white ring-2 ring-red-300'
                              : 'bg-red-600 hover:bg-red-700 text-white'
                          } disabled:opacity-50`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'cvs' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                <th className="py-2.5 pr-3">Candidat</th>
                <th className="py-2.5 px-3">Métier visé</th>
                <th className="py-2.5 px-3">Expérience</th>
                <th className="py-2.5 px-3">Date &amp; Ville</th>
                <th className="py-2.5 px-3">WhatsApp</th>
                <th className="py-2.5 pl-3 text-right">Supprimer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCvs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Aucun CV enregistré.
                  </td>
                </tr>
              ) : (
                filteredCvs.map((cv) => {
                  const key = `CV:${cv.id}`;
                  const confirming = confirmDeleteKey === key;
                  const busy = deletingKey === key;
                  return (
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
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDelete('CV', cv.id, cv.nom)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black ${
                            confirming
                              ? 'bg-red-800 text-white ring-2 ring-red-300'
                              : 'bg-red-600 hover:bg-red-700 text-white'
                          } disabled:opacity-50`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'experts' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                <th className="py-2.5 pr-3">Expert</th>
                <th className="py-2.5 px-3">Domaine / Métier</th>
                <th className="py-2.5 px-3">Tarif &amp; Statut</th>
                <th className="py-2.5 px-3">Date &amp; Ville</th>
                <th className="py-2.5 px-3">WhatsApp</th>
                <th className="py-2.5 pl-3 text-right">Supprimer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExperts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Aucun expert enregistré dans experts.
                  </td>
                </tr>
              ) : (
                filteredExperts.map((exp) => {
                  const key = `EXPERT:${exp.id}`;
                  const confirming = confirmDeleteKey === key;
                  const busy = deletingKey === key;
                  const wa = exp.whatsapp || exp.phone || '';
                  return (
                    <tr key={exp.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-black text-[#071A3E]">{exp.name}</td>
                      <td className="py-3 px-3 font-bold text-indigo-800">{exp.profession}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-[#071A3E]">{exp.priceLabel || 'Sur devis'}</span>
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-black ${
                            exp.subscriptionStatus === 'ACTIF'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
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
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDelete('EXPERT', exp.id, exp.name)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black ${
                            confirming
                              ? 'bg-red-800 text-white ring-2 ring-red-300'
                              : 'bg-red-600 hover:bg-red-700 text-white'
                          } disabled:opacity-50`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

      </div>

      {/* MODAL ZOOM PHOTO / CAPTURE DE PAIEMENT */}
      {previewImageUrl && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-2xl w-full p-4 space-y-3 shadow-2xl border border-white/20">
            <div className="flex items-center justify-between">
              <span className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white flex items-center gap-2">
                <ZoomIn className="w-4 h-4 text-[#00C2A8]" />
                Aperçu Haute Résolution de la Preuve
              </span>
              <button
                type="button"
                onClick={() => setPreviewImageUrl(null)}
                className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200"
              >
                <X className="w-5 h-5 text-slate-700 dark:text-slate-200" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-800 max-h-[75vh] flex items-center justify-center">
              <img
                src={previewImageUrl}
                alt="Document plein écran"
                className="w-full h-auto max-h-[75vh] object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* MODAL MOTIF DE REJET */}
      {rejectModalTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <h3 className="font-display font-extrabold text-base text-red-600 flex items-center gap-2">
              <AlertTriangle className="w-5 h-5" />
              Motif du Refus
            </h3>
            <p className="text-xs text-slate-600">
              Précisez la raison du rejet qui sera notifiée au demandeur (ex. document flou, reçu introuvable, montant erroné) :
            </p>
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

      {/* MODAL RÉSOLUTION CONVOCATION AU CENTRE AVEC CODE MATRICULE */}
      {resolveClaimTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl border border-slate-200">
            <h3 className="font-display font-extrabold text-base text-[#071A3E] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              Validation de Comparution au Centre NAYO PRO
            </h3>
            <p className="text-xs text-slate-600">
              Le vendeur ou expert s&apos;est présenté au Centre NAYO PRO pour régler la réclamation. Saisissez son Code Matricule officiel pour certifier le passage et débloquer son compte :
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
              {resolveMatriculeError && (
                <p className="mt-1.5 text-xs font-bold text-red-600">{resolveMatriculeError}</p>
              )}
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
                Certifier le Passage &amp; Débloquer
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
