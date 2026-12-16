import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Heart,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Mic,
  Phone,
  Plus,
  Radio,
  Search,
  Send,
  Video,
  X,
} from 'lucide-react';
import { getCielOuvertSessionState, setCielOuvertSessionState, upsertAdminOrder } from '../lib/adminLiveBridge.ts';
import { buildWhatsAppLink, normalizeWhatsAppDigits } from '../lib/api.ts';
import { FOLLOW_UPDATED_EVENT, isFollowingId, toggleFollowId } from '../lib/captureValidation.ts';
import { formatWhatsappDisplay } from '../lib/cardFormat.ts';
import { useCurrency } from '../lib/currency.tsx';
import { tx, useLanguage } from '../lib/i18n.tsx';
import type { SubscriptionPlanId } from '../lib/subscriptionSystem.ts';
import type { UserAccount } from '../types.ts';
import { SubscriptionStatusWidget } from './SubscriptionStatusWidget.tsx';

export interface CielOuvertVendor {
  id: string;
  name: string;
  tableType: 'Table 2 Heures' | 'Table Demi-journée' | 'Table 1 Jour';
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
  onStartConversation?: (vendor: CielOuvertVendor) => void;
  onOpenSubscription?: (planId?: SubscriptionPlanId) => void;
}

const INITIAL_CIEL_OUVERT_VENDORS: CielOuvertVendor[] = [
  {
    id: 'co-v1',
    name: 'Boutique Maman Ngwasuma',
    tableType: 'Table 1 Jour',
    tablePriceUsd: 25,
    tradeKind: 'ACHETER',
    commune: 'Gombe · Kinshasa',
    whatsapp: '+243 821 338 794',
    status: 'ACTIF',
    liveVideoUrl: 'https://images.unsplash.com/photo-1556742049-0a67d5e86d26?auto=format&fit=crop&w=700&q=80',
    products: [
      {
        id: 'co-p1',
        name: 'Robe Wax Royale Originale',
        priceUsd: 35,
        description: 'Tissu 100% coton, tailles S à XXL, fait main à Kinshasa',
        photoUrl: 'https://images.unsplash.com/photo-1583391733956-3750e0ff4e8b?auto=format&fit=crop&w=600&q=80',
      },
      {
        id: 'co-p2',
        name: 'Sacs à main en Cuir Véritable',
        priceUsd: 45,
        description: 'Artisanat local de qualité supérieure, résistant',
        photoUrl: 'https://images.unsplash.com/photo-1584917865442-de89df76afd3?auto=format&fit=crop&w=600&q=80',
      },
    ],
  },
  {
    id: 'co-v2',
    name: 'Tech & Électronique Ciel Ouvert',
    tableType: 'Table Demi-journée',
    tablePriceUsd: 15,
    tradeKind: 'ACHETER',
    commune: 'Limete · Kinshasa',
    whatsapp: '+243 821 338 794',
    status: 'ACTIF',
    liveVideoUrl: 'https://images.unsplash.com/photo-1519389950473-47ba0277781c?auto=format&fit=crop&w=700&q=80',
    products: [
      {
        id: 'co-p3',
        name: 'Écouteurs Bluetooth Pro Max',
        priceUsd: 20,
        description: 'Son HD, autonomie 24h, réduction de bruit',
        photoUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80',
      },
    ],
  },
  {
    id: 'co-v3',
    name: 'Sono, Chaises & Tentes Live Express',
    tableType: 'Table 2 Heures',
    tablePriceUsd: 5,
    tradeKind: 'LOUER',
    commune: 'Bandalungwa · Kinshasa',
    whatsapp: '+243 821 338 794',
    status: 'ACTIF',
    liveVideoUrl: 'https://images.unsplash.com/photo-1470225620780-dba8ba36b745?auto=format&fit=crop&w=700&q=80',
    products: [
      {
        id: 'co-p4',
        name: 'Pack Sono + 50 Chaises Événement',
        priceUsd: 60,
        description: 'Location à la journée avec technicien son sur place',
        photoUrl: 'https://images.unsplash.com/photo-1505236858219-8359eb29e329?auto=format&fit=crop&w=600&q=80',
      },
    ],
  },
];

export const CielOuvertMarketView: React.FC<CielOuvertMarketViewProps> = ({
  currentUser,
  isAdmin = false,
  onRequireAuth,
  onStartConversation,
  onOpenSubscription,
}) => {
  const { lang } = useLanguage();
  const { formatPrimary } = useCurrency();

  const [cielOuvertActive, setCielOuvertActive] = useState<boolean>(() => {
    return getCielOuvertSessionState().active;
  });

  const [vendors, setVendors] = useState<CielOuvertVendor[]>(() => {
    const saved = localStorage.getItem('nayopro_ciel_ouvert_vendors');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      } catch {
        // fallback
      }
    }
    return INITIAL_CIEL_OUVERT_VENDORS;
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [voiceListening, setVoiceListening] = useState(false);
  const [searchPhotoName, setSearchPhotoName] = useState('');
  const [searchPhotoPreview, setSearchPhotoPreview] = useState('');
  const searchPhotoRef = useRef<HTMLInputElement | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [tradeMode, setTradeMode] = useState<'TOUS' | 'ACHETER' | 'LOUER'>('TOUS');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [, setFollowTick] = useState(0);

  // Inscription table vendeur
  const [showRegisterModal, setShowRegisterModal] = useState(false);
  const [selectedTableType, setSelectedTableType] = useState<'Table 2 Heures' | 'Table Demi-journée' | 'Table 1 Jour'>('Table 1 Jour');
  const [regStoreName, setRegStoreName] = useState('');
  const [regWhatsapp, setRegWhatsapp] = useState(currentUser?.phone || '');
  const [regCommune, setRegCommune] = useState(currentUser?.commune || 'Gombe');
  const [regIdentityDoc, setRegIdentityDoc] = useState('');
  const [regSuccessMsg, setRegSuccessMsg] = useState<string | null>(null);
  const [regError, setRegError] = useState<string | null>(null);

  // Modal Réserver / Devis / Discuter
  const [bookingVendor, setBookingVendor] = useState<{
    vendor: CielOuvertVendor;
    mode: 'RESERVER' | 'DEVIS';
  } | null>(null);
  const [bookingProduct, setBookingProduct] = useState('');
  const [bookingQty, setBookingQty] = useState(1);
  const [bookingNote, setBookingNote] = useState('');
  const [bookingPhone, setBookingPhone] = useState(currentUser?.phone || '');
  const [bookingDone, setBookingDone] = useState<string | null>(null);

  useEffect(() => {
    const onLiveChange = () => {
      setCielOuvertActive(getCielOuvertSessionState().active);
    };
    const onVendorsChange = () => {
      const saved = localStorage.getItem('nayopro_ciel_ouvert_vendors');
      if (saved) {
        try {
          const parsed = JSON.parse(saved);
          if (Array.isArray(parsed)) setVendors(parsed);
        } catch {
          // ignore
        }
      }
    };
    const onFollowChange = () => setFollowTick((t) => t + 1);
    window.addEventListener('nayopro_ciel_ouvert_updated', onLiveChange);
    window.addEventListener('nayopro_ciel_ouvert_vendors_updated', onVendorsChange);
    window.addEventListener('storage', onLiveChange);
    window.addEventListener(FOLLOW_UPDATED_EVENT, onFollowChange);
    const clockTimer = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => {
      window.clearInterval(clockTimer);
      window.removeEventListener('nayopro_ciel_ouvert_updated', onLiveChange);
      window.removeEventListener('nayopro_ciel_ouvert_vendors_updated', onVendorsChange);
      window.removeEventListener('storage', onLiveChange);
      window.removeEventListener(FOLLOW_UPDATED_EVENT, onFollowChange);
    };
  }, []);

  const handleVoiceSearch = () => {
    const win = window as unknown as {
      SpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: () => void; onend: () => void; start: () => void };
      webkitSpeechRecognition?: new () => { lang: string; interimResults: boolean; onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onerror: () => void; onend: () => void; start: () => void };
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setStatusBanner('Recherche vocale non supportée sur ce navigateur — saisissez ou utilisez la photo.');
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = 'fr-FR';
      rec.interimResults = false;
      setVoiceListening(true);
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) setSearchQuery(transcript.trim());
      };
      rec.onerror = () => setVoiceListening(false);
      rec.onend = () => setVoiceListening(false);
      rec.start();
    } catch {
      setVoiceListening(false);
    }
  };

  const handlePhotoSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSearchPhotoName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setSearchPhotoPreview(reader.result);
    };
    reader.readAsDataURL(file);
    const stem = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
    if (stem && !/^(img|dsc|photo|screenshot|capture|\d+)$/i.test(stem)) {
      setSearchQuery(stem);
    }
    setStatusBanner(`Recherche par photo activée (${file.name}).`);
  };

  const liveClockLabel = useMemo(() => {
    const d = new Date(nowTick);
    const dateStr = d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
    const timeStr = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const endOfSession = new Date(d);
    endOfSession.setHours(18, 0, 0, 0);
    const diffSec = Math.max(0, Math.floor((endOfSession.getTime() - d.getTime()) / 1000));
    const hh = String(Math.floor(diffSec / 3600)).padStart(2, '0');
    const mm = String(Math.floor((diffSec % 3600) / 60)).padStart(2, '0');
    const ss = String(diffSec % 60).padStart(2, '0');
    const countdown = diffSec > 0 ? `Fin dans ${hh}h ${mm}m ${ss}s` : 'Prolongation Live active';
    return `${dateStr} · ${timeStr} · ${countdown}`;
  }, [nowTick]);

  const toggleAdminActivation = () => {
    const nextState = !cielOuvertActive;
    setCielOuvertSessionState({ active: nextState });
    setCielOuvertActive(nextState);
    setStatusBanner(
      nextState
        ? tx(
            lang,
            'Marché Ciel Ouvert activé ! Notification push envoyée à tous les utilisateurs et bannière dorée affichée en direct.',
            'Zando Ciel Ouvert epeti! Notification etindami.',
            'Open Sky Market activated! Push notification sent to all users.',
            'Soko la Ciel Ouvert limewashwa!'
          )
        : tx(
            lang,
            'Marché Ciel Ouvert désactivé automatiquement.',
            'Zando Ciel Ouvert ekangami.',
            'Open Sky Market deactivated.',
            'Soko la Ciel Ouvert limefungwa.'
          )
    );
  };

  const handleVendorRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!regStoreName.trim() || !regWhatsapp.trim() || !regIdentityDoc.trim()) {
      setRegError(
        tx(
          lang,
          'Veuillez remplir tous les champs KYC obligatoires (Nom, WhatsApp, Pièce d’identité).',
          'Jaza maelezo yote.',
          'Please fill in all mandatory KYC fields.',
          'Tafadhali jaza sehemu zote za KYC.'
        )
      );
      return;
    }

    const priceMap = {
      'Table 2 Heures': 5,
      'Table Demi-journée': 15,
      'Table 1 Jour': 25,
    };

    const newVendor: CielOuvertVendor = {
      id: `co-v-${Date.now()}`,
      name: regStoreName.trim(),
      tableType: selectedTableType,
      tablePriceUsd: priceMap[selectedTableType],
      tradeKind: tradeMode === 'LOUER' ? 'LOUER' : 'ACHETER',
      commune: regCommune,
      whatsapp: regWhatsapp.trim(),
      status: isAdmin ? 'ACTIF' : 'EN ATTENTE',
      liveVideoUrl: 'https://images.unsplash.com/photo-1556742049-0a67d5e86d26?auto=format&fit=crop&w=700&q=80',
      products: [
        {
          id: `co-p-${Date.now()}`,
          name: `${regStoreName.trim()} - Produit Vedette`,
          priceUsd: 25,
          description: 'Disponible en direct au Marché Ciel Ouvert NAYOPRO',
          photoUrl: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80',
        },
      ],
    };

    const updated = [newVendor, ...vendors];
    setVendors(updated);
    localStorage.setItem('nayopro_ciel_ouvert_vendors', JSON.stringify(updated));

    try {
      const capturesRaw = localStorage.getItem('nayopro_payment_captures');
      const captures = capturesRaw ? JSON.parse(capturesRaw) : [];
      const newCap = {
        id: `pay-cap-co-${Date.now()}`,
        submittedAt: new Date().toISOString(),
        payerName: regStoreName.trim(),
        payerPhone: regWhatsapp.trim(),
        beneficiaryName: 'NAYO PRO Marché Ciel Ouvert',
        beneficiaryPhone: '+243 821 338 794',
        targetType: 'TABLE_CIEL_OUVERT',
        targetRef: selectedTableType,
        amount: priceMap[selectedTableType],
        currency: 'USD',
        operator: 'Mobile Money',
        transactionRef: `CO-${Date.now().toString().slice(-6)}`,
        screenshotUrl: regIdentityDoc,
        status: isAdmin ? 'VALIDE' : 'EN_ATTENTE',
        verifiedAt: isAdmin ? new Date().toISOString() : undefined,
      };
      captures.unshift(newCap);
      localStorage.setItem('nayopro_payment_captures', JSON.stringify(captures));
      window.dispatchEvent(new CustomEvent('nayopro_captures_updated', { detail: captures }));
    } catch {
      // ignore
    }

    setRegSuccessMsg(
      tx(
        lang,
        isAdmin
          ? 'Table enregistrée et activée par l’Admin avec succès !'
          : 'Demande de table enregistrée. Paiement Mobile Money transmis à l’Admin pour validation.',
        'Table ezwami.',
        'Table registered successfully.',
        'Meza imesajiliwa mafanikio.'
      )
    );
    setTimeout(() => {
      setShowRegisterModal(false);
      setRegSuccessMsg(null);
      setRegStoreName('');
      setRegIdentityDoc('');
    }, 2200);
  };

  const handleConfirmBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingVendor) return;
    if (!currentUser) {
      setBookingVendor(null);
      onRequireAuth();
      return;
    }
    const { vendor, mode } = bookingVendor;
    const itemName = bookingProduct || vendor.products[0]?.name || 'Table Live';
    const matchedProd = vendor.products.find((p) => p.name === itemName) || vendor.products[0];
    const unitUsd = matchedProd ? matchedProd.priceUsd : vendor.tablePriceUsd;
    const totalUsd = Math.max(1, unitUsd * Math.max(1, bookingQty));
    try {
      upsertAdminOrder({
        id: `ord-co-${Date.now()}`,
        orderNumber: `CO-${mode === 'DEVIS' ? 'DEV' : 'RES'}-${Date.now().toString().slice(-5)}`,
        clientName: currentUser.name,
        clientPhone: bookingPhone || currentUser.phone || '+243 821 338 794',
        vendorName: vendor.name,
        vendorPhone: vendor.whatsapp,
        itemName: `${mode === 'DEVIS' ? '[DEVIS CIEL OUVERT] ' : ''}${itemName}`,
        quantity: Math.max(1, bookingQty),
        amountUsd: totalUsd,
        amountCdf: Math.round(totalUsd * 2300),
        paymentMode: 'Ciel Ouvert (0%)',
        status: 'EN ATTENTE',
        createdAt: new Date().toISOString(),
        note: bookingNote.trim() || `Table ${vendor.tableType} · ${vendor.commune}`,
      });
    } catch {
      // ignore storage quota errors
    }
    setBookingDone(
      mode === 'DEVIS'
        ? `Demande de devis envoyée à ${vendor.name} (${itemName}). Réponse rapide sur votre WhatsApp ${bookingPhone || currentUser.phone}.`
        : `Réservation confirmée chez ${vendor.name} (${bookingQty}× ${itemName}) — 0% Commission NAYO PRO.`
    );
    setTimeout(() => {
      setStatusBanner(
        mode === 'DEVIS'
          ? `Devis envoyé à ${vendor.name} ✓`
          : `Réservation confirmée chez ${vendor.name} ✓`
      );
      setBookingVendor(null);
      setBookingDone(null);
      setBookingNote('');
    }, 1800);
  };

  const filteredVendors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return vendors.filter((v) => {
      if (tradeMode !== 'TOUS' && (v.tradeKind || 'ACHETER') !== tradeMode) {
        return false;
      }
      if (!q) return true;
      const hay = `${v.name} ${v.commune} ${v.tableType} ${v.products.map((p) => p.name + ' ' + p.description).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vendors, searchQuery, tradeMode]);

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      {statusBanner && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusBanner}</span>
          </span>
          <button type="button" onClick={() => setStatusBanner(null)} className="text-xs underline">
            OK
          </button>
        </div>
      )}

      {/* BANNIÈRE DORÉE CIEL OUVERT EN DIRECT */}
      <div
        className={`rounded-3xl p-6 sm:p-8 text-white shadow-xl transition-all ${
          cielOuvertActive
            ? 'bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-500 border-2 border-yellow-300'
            : 'bg-[#071A3E] border border-slate-700'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-black/30 backdrop-blur-xs text-xs font-black uppercase tracking-wider text-yellow-200">
              <Radio className={`w-4 h-4 ${cielOuvertActive ? 'text-red-400 animate-pulse' : 'text-slate-400'}`} />
              <span>{cielOuvertActive ? 'MARCHÉ CIEL OUVERT - EN DIRECT' : 'Ciel Ouvert - Administration'}</span>
            </div>
            <h1 className="font-display font-black text-2xl sm:text-4xl tracking-tight">
              {cielOuvertActive ? 'Le Grand Marché Live 26 Provinces' : 'Session Marché Ciel Ouvert'}
            </h1>
            <p className="text-xs sm:text-sm text-yellow-50/90 max-w-2xl">
              Découvrez les vendeurs en direct comme sur TikTok Live, achetez ou louez sans commission (0% NAYO PRO), et réservez votre table.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {isAdmin && (
              <button
                type="button"
                onClick={toggleAdminActivation}
                className={`px-5 py-3 rounded-2xl font-black text-xs sm:text-sm shadow-md transition-all ${
                  cielOuvertActive
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-[#FFC107] hover:bg-amber-300 text-[#071A3E]'
                }`}
              >
                {cielOuvertActive ? 'Désactiver le Direct' : 'ACTIVER MARCHÉ CIEL OUVERT'}
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (!currentUser) onRequireAuth();
                else setShowRegisterModal(true);
              }}
              className="px-5 py-3 rounded-2xl bg-white text-[#071A3E] hover:bg-yellow-50 font-black text-xs sm:text-sm shadow-md inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4 text-amber-600" />
              <span>Réserver une Table Vendeur</span>
            </button>
          </div>
        </div>

        <div className="mt-6 pt-5 border-t border-white/20 flex flex-wrap items-center justify-between gap-4 text-xs sm:text-sm font-bold">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-yellow-200" />
            <span>Session Kinshasa & Provinces · 0% Commission NAYO PRO</span>
          </div>
          <div className="flex items-center gap-2 font-mono-num bg-black/25 px-4 py-2 rounded-xl">
            <Clock className="w-4 h-4 text-yellow-300 shrink-0" />
            <span>{cielOuvertActive ? `EN DIRECT · ${liveClockLabel}` : `En attente d’activation Admin · ${liveClockLabel}`}</span>
          </div>
        </div>
      </div>

      <SubscriptionStatusWidget
        currentUser={currentUser}
        compact
        contextLabel="Marché Ciel Ouvert"
        onRenewSubscription={(planId) => {
          if (onOpenSubscription) onOpenSubscription(planId);
          else onRequireAuth();
        }}
      />

      {/* Barre de Recherche Texte + Voix + Photo & Filtres ACHETER / LOUER */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 flex flex-col gap-3 shadow-sm">
        <div className="flex flex-col md:flex-row items-center justify-between gap-3">
          <div className="relative flex-1 w-full flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={tx(
                  lang,
                  'Rechercher un vendeur ou un produit Ciel Ouvert...',
                  'Luka motekisi to eloko...',
                  'Search Open Sky vendor or product...',
                  'Tafuta muuzaji au bidhaa...'
                )}
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm dark:text-white"
              />
            </div>
            <button
              type="button"
              onClick={handleVoiceSearch}
              title="Recherche vocale"
              aria-label="Recherche vocale"
              className={`h-11 w-11 rounded-xl border flex items-center justify-center shrink-0 transition-colors ${
                voiceListening
                  ? 'bg-red-600 text-white border-red-600 animate-pulse'
                  : 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-[#071A3E] dark:text-[#FFC107] hover:bg-slate-200'
              }`}
            >
              <Mic className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => searchPhotoRef.current?.click()}
              title="Recherche par photo"
              aria-label="Recherche par photo"
              className="h-11 w-11 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-[#071A3E] dark:text-[#00C2A8] hover:bg-slate-200 flex items-center justify-center shrink-0 transition-colors"
            >
              <Camera className="w-4 h-4" />
            </button>
            <input
              ref={searchPhotoRef}
              type="file"
              accept="image/*"
              onChange={handlePhotoSearchChange}
              className="hidden"
            />
          </div>

        <div className="flex items-center gap-2 w-full md:w-auto">
          {(['TOUS', 'ACHETER', 'LOUER'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setTradeMode(m)}
              className={`flex-1 md:flex-initial px-4 py-3 rounded-xl text-xs sm:text-sm font-black transition-all ${
                tradeMode === m
                  ? 'bg-[#071A3E] text-[#FFC107] shadow-sm'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              }`}
            >
              {m === 'TOUS' ? 'Tout' : m === 'LOUER' ? 'LOUER' : 'ACHETER'}
            </button>
          ))}
        </div>
        </div>
        {searchPhotoPreview && (
          <div className="flex items-center justify-between gap-2 bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <img src={searchPhotoPreview} alt="Recherche photo" className="w-8 h-8 rounded-lg object-cover shrink-0" />
              <span className="font-bold text-amber-900 dark:text-amber-200 truncate">Photo analysée : {searchPhotoName}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchPhotoPreview('');
                setSearchPhotoName('');
              }}
              className="text-red-600 font-black px-2"
            >
              ×
            </button>
          </div>
        )}
      </div>

      {/* FEED DES VENDEURS EN LIVE */}
      <div className="space-y-6">
        <h2 className="font-display font-black text-xl text-[#071A3E] dark:text-white flex items-center gap-2">
          <Video className="w-5 h-5 text-red-600" />
          <span>Vendeurs Actifs en Direct ({filteredVendors.length})</span>
        </h2>

        {filteredVendors.length === 0 ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-8 text-center space-y-3">
            <p className="font-display font-bold text-base text-slate-700 dark:text-slate-300">
              Aucun vendeur correspondant. Réservez votre table ou affichez toutes les offres !
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              {tradeMode !== 'TOUS' && (
                <button
                  type="button"
                  onClick={() => setTradeMode('TOUS')}
                  className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-white font-black text-xs"
                >
                  Voir tout
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (!currentUser) onRequireAuth();
                  else setShowRegisterModal(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs"
              >
                Réserver une Table Ciel Ouvert
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredVendors.map((vendor) => {
              const followed = isFollowingId(vendor.id);
              return (
                <div
                  key={vendor.id}
                  className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col justify-between hover:border-amber-400 transition-colors"
                >
                  <div>
                    {/* Vidéo / Photo LIVE */}
                    <div className="relative h-48 bg-slate-900 overflow-hidden">
                      {vendor.liveVideoUrl ? (
                        <img src={vendor.liveVideoUrl} alt={vendor.name} className="w-full h-full object-cover opacity-90" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-white font-black text-2xl">
                          {vendor.name.slice(0, 2).toUpperCase()}
                        </div>
                      )}
                      <div className="absolute top-3 left-3 bg-red-600 text-white px-3 py-1 rounded-full text-[10px] font-black tracking-widest flex items-center gap-1.5 shadow-md">
                        <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                        <span>LIVE CIEL OUVERT</span>
                      </div>
                      <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-xs text-yellow-300 px-3 py-1 rounded-full text-xs font-black">
                        {vendor.tableType}
                      </div>
                    </div>

                    {/* Infos Vendeur */}
                    <div className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                            {vendor.name}
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                            <span>{vendor.commune}</span>
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleFollowId(vendor.id)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-xl text-[11px] font-black transition-colors ${
                            followed
                              ? 'bg-[#071A3E] text-[#FFC107]'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                          }`}
                        >
                          <Heart className={`w-3.5 h-3.5 ${followed ? 'fill-[#FFC107] text-[#FFC107]' : ''}`} />
                          <span>{followed ? 'Suivi ✓' : 'Suivre'}</span>
                        </button>
                      </div>

                      {/* Produits de la Table */}
                      <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <p className="text-[11px] font-extrabold text-slate-400 uppercase tracking-wider">
                          Produits sur la Table · 0% Commission
                        </p>
                        {vendor.products.map((prod) => (
                          <div key={prod.id} className="flex items-center justify-between gap-2 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-xl">
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{prod.name}</p>
                              <p className="text-[11px] text-slate-500 truncate">{prod.description}</p>
                            </div>
                            <span className="text-xs font-mono-num font-black text-[#071A3E] dark:text-yellow-300 shrink-0">
                              {formatPrimary(prod.priceUsd * 2850)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Boutons d'Action Directe : WhatsApp, Appeler, Réserver, Devis, Discuter */}
                  <div className="p-4 pt-0 space-y-2">
                    <a
                      href={buildWhatsAppLink(
                        `Bonjour ${vendor.name}, je vous contacte depuis le Marché Ciel Ouvert NAYOPRO.`,
                        vendor.whatsapp
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full min-h-[40px] rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold flex items-center justify-center gap-2 shadow-sm"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>Contacter WhatsApp · {formatWhatsappDisplay(vendor.whatsapp)}</span>
                    </a>

                    <div className="grid grid-cols-2 gap-2">
                      <a
                        href={`tel:+${normalizeWhatsAppDigits(vendor.whatsapp)}`}
                        className="min-h-[38px] rounded-xl bg-[#071A3E] text-white text-[11px] font-extrabold flex items-center justify-center gap-1 hover:bg-[#0A2A5E]"
                      >
                        <Phone className="w-3.5 h-3.5 text-yellow-300" />
                        <span>Appeler</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUser) {
                            onRequireAuth();
                            return;
                          }
                          if (onStartConversation) {
                            onStartConversation(vendor);
                          } else {
                            setBookingProduct(vendor.products[0]?.name || '');
                            setBookingVendor({ vendor, mode: 'DEVIS' });
                          }
                        }}
                        className="min-h-[38px] rounded-xl bg-slate-100 dark:bg-slate-800 text-[#071A3E] dark:text-white text-[11px] font-extrabold flex items-center justify-center gap-1 hover:bg-slate-200"
                      >
                        <MessageSquareText className="w-3.5 h-3.5 text-[#00C2A8]" />
                        <span>Discuter</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUser) {
                            onRequireAuth();
                            return;
                          }
                          setBookingProduct(vendor.products[0]?.name || '');
                          setBookingQty(1);
                          setBookingVendor({ vendor, mode: 'RESERVER' });
                        }}
                        className="min-h-[38px] rounded-xl bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold flex items-center justify-center gap-1 hover:bg-emerald-400"
                      >
                        <span>Réserver</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!currentUser) {
                            onRequireAuth();
                            return;
                          }
                          setBookingProduct(vendor.products[0]?.name || '');
                          setBookingQty(1);
                          setBookingVendor({ vendor, mode: 'DEVIS' });
                        }}
                        className="min-h-[38px] rounded-xl bg-[#FFC107] text-[#071A3E] text-[11px] font-extrabold flex items-center justify-center gap-1 hover:bg-amber-300"
                      >
                        <span>Demander un Devis</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL RÉSERVATION PRODUIT / DEMANDE DE DEVIS */}
      {bookingVendor && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmBooking}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black text-amber-600 uppercase">Ciel Ouvert · 0% Commission</p>
                <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                  {bookingVendor.mode === 'DEVIS' ? 'Demander un Devis' : 'Réserver sur la Table'} — {bookingVendor.vendor.name}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBookingVendor(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {bookingDone ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{bookingDone}</span>
              </div>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Produit concerné *</label>
                  <select
                    value={bookingProduct}
                    onChange={(e) => setBookingProduct(e.target.value)}
                    className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-sm dark:bg-slate-800 dark:text-white"
                  >
                    {bookingVendor.vendor.products.map((p) => (
                      <option key={p.id} value={p.name}>
                        {p.name} ({p.priceUsd} $)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Quantité</label>
                    <input
                      type="number"
                      min={1}
                      value={bookingQty}
                      onChange={(e) => setBookingQty(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-sm font-mono-num dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Votre WhatsApp *</label>
                    <input
                      type="tel"
                      required
                      value={bookingPhone}
                      onChange={(e) => setBookingPhone(e.target.value)}
                      placeholder="+243 ..."
                      className="w-full h-11 rounded-xl border border-slate-300 dark:border-slate-700 px-3 text-sm font-mono-num dark:bg-slate-800 dark:text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Précisions / Adresse</label>
                  <textarea
                    rows={2}
                    value={bookingNote}
                    onChange={(e) => setBookingNote(e.target.value)}
                    placeholder="Couleur, taille, lieu de livraison..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm dark:bg-slate-800 dark:text-white"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-sm inline-flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  <span>{bookingVendor.mode === 'DEVIS' ? 'Envoyer la demande de devis' : 'Confirmer la réservation'}</span>
                </button>
              </>
            )}
          </form>
        </div>
      )}

      {/* MODAL RÉSERVATION / INSCRIPTION VENDEUR CIEL OUVERT */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-black text-amber-600 uppercase tracking-wider">Marché Ciel Ouvert · 0% Commission</p>
                <h3 className="font-display font-black text-xl text-[#071A3E] dark:text-white">Réserver une Table Vendeur</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {regError && <div className="p-3.5 rounded-xl bg-red-50 text-red-700 text-xs font-semibold">{regError}</div>}
            {regSuccessMsg && (
              <div className="p-3.5 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{regSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleVendorRegistration} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Nom de votre Boutique / Vendeur *</label>
                <input
                  type="text"
                  required
                  value={regStoreName}
                  onChange={(e) => setRegStoreName(e.target.value)}
                  placeholder="Ex. Boutique Maman Kinshasa"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Type de Table * (3 formules)</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'Table 2 Heures', price: '5 $ (14.250 CDF)' },
                    { id: 'Table Demi-journée', price: '15 $ (42.750 CDF)' },
                    { id: 'Table 1 Jour', price: '25 $ (71.250 CDF)' },
                  ].map((tbl) => (
                    <button
                      key={tbl.id}
                      type="button"
                      onClick={() => setSelectedTableType(tbl.id as 'Table 2 Heures' | 'Table Demi-journée' | 'Table 1 Jour')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        selectedTableType === tbl.id
                          ? 'bg-[#071A3E] text-white border-[#071A3E]'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <p className="text-xs font-black">{tbl.id}</p>
                      <p className="text-[11px] font-mono-num text-yellow-300 mt-1">{tbl.price}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Numéro WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={regWhatsapp}
                  onChange={(e) => setRegWhatsapp(e.target.value)}
                  placeholder="+243 821 338 794"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-mono-num dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Commune / Localisation *</label>
                <input
                  type="text"
                  required
                  value={regCommune}
                  onChange={(e) => setRegCommune(e.target.value)}
                  placeholder="Gombe, Limete, Bandal..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Numéro Pièce d’identité (KYC Vendeur) *</label>
                <input
                  type="text"
                  required
                  value={regIdentityDoc}
                  onChange={(e) => setRegIdentityDoc(e.target.value)}
                  placeholder="N° Carte d’identité ou Passeport"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-1">
                <p className="font-bold">Règle 0% Commission & Paiement Table :</p>
                <p>NAYO PRO ne prélève aucun pourcentage sur vos ventes. Vous payez uniquement le tarif de la table choisie.</p>
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-sm hover:bg-emerald-400 shadow-md"
              >
                Confirmer & Payer la Table (Mobile Money / Admin)
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
