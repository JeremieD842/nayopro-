/**
 * NAYO PRO - Central Admin Live Bridge & Communication Hub
 * Connects all user submissions (KYC, payment captures, 15% debts, claims, Ciel Ouvert tables)
 * to the Founder Administrator Dashboard (dimbelejeremie50@gmail.com) in real-time.
 */

import { doc, getDoc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { firestoreDb } from './firebase.ts';
import { fetchAppSettingsDocOnline, saveAppSettingsDocOnline } from './firestoreSync.ts';
import type { AppSettingsConfig } from '../types.ts';

function normalizeWaDigits(raw: string): string {
  let digits = String(raw || '').replace(/[^\d]/g, '');
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('0') && digits.length === 10) digits = `243${digits.slice(1)}`;
  return digits;
}

// -------------------------------------------------------------
// 1. KYC & OFFICIAL WALLET VALIDATION
// -------------------------------------------------------------
export interface KycSubmission {
  id: string;
  userId: string;
  fullName: string;
  role: 'CLIENT' | 'VENDEUR' | 'FOURNISSEUR' | 'EXPERT' | 'ENTREPRISE';
  phone: string;
  email?: string;
  province: string;
  commune: string;
  quartier: string;
  addressExact?: string;
  matricule: string;
  idCardPhotoUrl: string;
  avatarUrl?: string;
  tradeProfession?: string;
  submittedAt: string;
  status: 'EN_ATTENTE' | 'VALIDE' | 'REJETE';
  rejectionReason?: string;
  activatedWalletNumber?: string;
  isWalletActivated: boolean;
}

const DEFAULT_KYC_SEED: KycSubmission[] = [
  {
    id: 'kyc-v1',
    userId: 'usr-v-001',
    fullName: 'Mbuyi Kalala Alphonse',
    role: 'VENDEUR',
    phone: '',
    email: 'mbuyi.commerce@gmail.com',
    province: 'Kinshasa',
    commune: 'Gombe',
    quartier: 'Haut-Commandement',
    addressExact: 'Avenue de la Justice, N° 45',
    matricule: 'NAYO-VD-2025-084',
    idCardPhotoUrl: 'https://images.unsplash.com/photo-1544717305-2782549b5136?auto=format&fit=crop&w=600&q=80',
    avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=300&q=80',
    tradeProfession: 'Matériaux de Construction & Ciment',
    submittedAt: new Date(Date.now() - 4 * 3600000).toISOString(),
    status: 'EN_ATTENTE',
    isWalletActivated: false,
  },
  {
    id: 'kyc-ex2',
    userId: 'usr-ex-002',
    fullName: 'Kabongo Mukendi Jean-Pierre',
    role: 'EXPERT',
    phone: '+243 999 123 456',
    email: 'kabongo.btp@gmail.com',
    province: 'Kinshasa',
    commune: 'Limete',
    quartier: 'Résidentiel',
    addressExact: '7e Rue Limete Industriel',
    matricule: 'NAYO-EX-2025-102',
    idCardPhotoUrl: 'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=600&q=80',
    avatarUrl: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=300&q=80',
    tradeProfession: 'Ingénieur BTP & Gros Œuvre',
    submittedAt: new Date(Date.now() - 12 * 3600000).toISOString(),
    status: 'VALIDE',
    activatedWalletNumber: '+243 999 123 456',
    isWalletActivated: true,
  },
  {
    id: 'kyc-ent3',
    userId: 'usr-ent-003',
    fullName: 'Katanga BTP & Travaux SARL',
    role: 'ENTREPRISE',
    phone: '+243 812 555 789',
    email: 'contact@katangabtp.cd',
    province: 'Haut-Katanga',
    commune: 'Lubumbashi',
    quartier: 'Golf Météo',
    addressExact: 'Avenue Munama, N° 12',
    matricule: 'NAYO-EN-2025-019',
    idCardPhotoUrl: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=600&q=80',
    avatarUrl: 'https://images.unsplash.com/photo-1577495508048-b635879837f1?auto=format&fit=crop&w=300&q=80',
    tradeProfession: 'Génie Civil, Électricité Haute Tension & Forages',
    submittedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    status: 'EN_ATTENTE',
    isWalletActivated: false,
  },
];

export function getKycSubmissions(): KycSubmission[] {
  try {
    const raw = localStorage.getItem('nayopro_kyc_submissions');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return DEFAULT_KYC_SEED;
}

export function saveKycSubmissions(list: KycSubmission[]): void {
  localStorage.setItem('nayopro_kyc_submissions', JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('nayopro_kyc_updated', { detail: list }));
}

export function activateVendorKycWallet(kycId: string): KycSubmission[] {
  const current = getKycSubmissions();
  const updated = current.map((item) => {
    if (item.id === kycId) {
      return {
        ...item,
        status: 'VALIDE' as const,
        isWalletActivated: true,
        activatedWalletNumber: item.phone,
      };
    }
    return item;
  });
  saveKycSubmissions(updated);

  // Sync to vendor wallets map
  const found = updated.find((i) => i.id === kycId);
  if (found) {
    try {
      const walletsRaw = localStorage.getItem('nayopro_vendor_wallets');
      const wallets = walletsRaw ? JSON.parse(walletsRaw) : {};
      wallets[found.phone.replace(/\D/g, '')] = {
        activated: true,
        walletNumber: found.phone,
        matricule: found.matricule,
        vendorName: found.fullName,
        activatedAt: new Date().toISOString(),
      };
      localStorage.setItem('nayopro_vendor_wallets', JSON.stringify(wallets));
    } catch {
      // ignore
    }
  }
  return updated;
}

export function rejectVendorKycDossier(kycId: string, reason: string): KycSubmission[] {
  const current = getKycSubmissions();
  const updated = current.map((item) => {
    if (item.id === kycId) {
      return {
        ...item,
        status: 'REJETE' as const,
        rejectionReason: reason,
        isWalletActivated: false,
      };
    }
    return item;
  });
  saveKycSubmissions(updated);
  return updated;
}

// -------------------------------------------------------------
// 2. PAYMENT PROOFS & CAPTURES
// -------------------------------------------------------------
export interface PaymentCapture {
  id: string;
  submittedAt: string;
  payerName: string;
  payerPhone: string;
  beneficiaryName: string;
  beneficiaryPhone: string;
  targetType: 'COMMANDE_MARCHE' | 'COMMISSION_20' | 'COMMISSION_15' | 'TABLE_CIEL_OUVERT' | 'ABONNEMENT';
  targetRef: string;
  amount: number;
  currency: 'USD' | 'CDF';
  operator: 'M-Pesa' | 'Orange Money' | 'Airtel Money';
  transactionRef: string;
  screenshotUrl: string;
  status: 'EN_ATTENTE' | 'VALIDE' | 'REJETE';
  verifiedAt?: string;
  rejectionReason?: string;
}

const DEFAULT_PAYMENTS_SEED: PaymentCapture[] = [
  {
    id: 'pay-cap-1',
    submittedAt: new Date(Date.now() - 35 * 60000).toISOString(),
    payerName: 'Merveille Tshimanga',
    payerPhone: '+243 897 112 233',
    beneficiaryName: 'Boutique Maman Ngwasuma',
    beneficiaryPhone: '+243 821 338 794',
    targetType: 'COMMANDE_MARCHE',
    targetRef: 'NAYO-FAC-049',
    amount: 80,
    currency: 'USD',
    operator: 'M-Pesa',
    transactionRef: 'MP24309817726',
    screenshotUrl: 'https://images.unsplash.com/photo-1556742049-0a67d5e86d26?auto=format&fit=crop&w=600&q=80',
    status: 'EN_ATTENTE',
  },
  {
    id: 'pay-cap-2',
    submittedAt: new Date(Date.now() - 90 * 60000).toISOString(),
    payerName: 'Boutique Ciment Kin',
    payerPhone: '+243 812 334 455',
    beneficiaryName: 'NAYO PRO Plateforme',
    beneficiaryPhone: '+243 821 338 794',
    targetType: 'COMMISSION_20',
    targetRef: 'DETTE-20-FAC-001',
    amount: 20,
    currency: 'USD',
    operator: 'Orange Money',
    transactionRef: 'OM8871236541',
    screenshotUrl: 'https://images.unsplash.com/photo-1554224155-8d04cb21cd6c?auto=format&fit=crop&w=600&q=80',
    status: 'EN_ATTENTE',
  },
  {
    id: 'pay-cap-3',
    submittedAt: new Date(Date.now() - 3 * 3600000).toISOString(),
    payerName: 'Tech & Électronique Ciel Ouvert',
    payerPhone: '+243 971 002 991',
    beneficiaryName: 'NAYO PRO Ciel Ouvert',
    beneficiaryPhone: '+243 821 338 794',
    targetType: 'TABLE_CIEL_OUVERT',
    targetRef: 'TABLE-DEMI-JOURNEE',
    amount: 15,
    currency: 'USD',
    operator: 'Airtel Money',
    transactionRef: 'AIR77889922',
    screenshotUrl: 'https://images.unsplash.com/photo-1526304640581-d334cdbbf45e?auto=format&fit=crop&w=600&q=80',
    status: 'VALIDE',
    verifiedAt: new Date(Date.now() - 2 * 3600000).toISOString(),
  },
];

export function getPaymentCaptures(): PaymentCapture[] {
  try {
    const raw = localStorage.getItem('nayopro_payment_captures');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return DEFAULT_PAYMENTS_SEED;
}

export function savePaymentCaptures(list: PaymentCapture[]): void {
  localStorage.setItem('nayopro_payment_captures', JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('nayopro_captures_updated', { detail: list }));
}

export function validatePaymentCapture(captureId: string): PaymentCapture[] {
  const current = getPaymentCaptures();
  const updated = current.map((cap) => {
    if (cap.id === captureId) {
      return {
        ...cap,
        status: 'VALIDE' as const,
        verifiedAt: new Date().toISOString(),
      };
    }
    return cap;
  });
  savePaymentCaptures(updated);
  return updated;
}

export function rejectPaymentCapture(captureId: string, reason: string): PaymentCapture[] {
  const current = getPaymentCaptures();
  const updated = current.map((cap) => {
    if (cap.id === captureId) {
      return {
        ...cap,
        status: 'REJETE' as const,
        rejectionReason: reason,
      };
    }
    return cap;
  });
  savePaymentCaptures(updated);
  return updated;
}

// -------------------------------------------------------------
// 3. 20% DEBT & AUTO 24H BLOCKING
// -------------------------------------------------------------
export interface VendorDebt {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorPhone: string;
  vendorMatricule: string;
  orderNumber: string;
  saleAmountUsd: number;
  debtUsd: number;
  createdAt: string;
  hoursElapsed: number;
  status: 'IMPAYEE' | 'EN_VERIFICATION' | 'PAYEE' | 'BLOQUE_24H';
  reminderCount: number;
  blocked: boolean;
  proofScreenshotUrl?: string;
  proofReference?: string;
}

const DEFAULT_DEBTS_SEED: VendorDebt[] = [
  {
    id: 'debt-1',
    vendorId: 'v-001',
    vendorName: 'Quincaillerie Centrale Kinshasa',
    vendorPhone: '',
    vendorMatricule: 'NAYO-VD-2025-014',
    orderNumber: 'NAYO-FAC-001',
    saleAmountUsd: 100,
    debtUsd: 20,
    createdAt: new Date(Date.now() - 7 * 3600000).toISOString(),
    hoursElapsed: 7,
    status: 'IMPAYEE',
    reminderCount: 2,
    blocked: false,
  },
  {
    id: 'debt-2',
    vendorId: 'v-002',
    vendorName: 'Dépôt Matériaux Bandal',
    vendorPhone: '+243 890 001 122',
    vendorMatricule: 'NAYO-VD-2025-055',
    orderNumber: 'NAYO-FAC-019',
    saleAmountUsd: 250,
    debtUsd: 50,
    createdAt: new Date(Date.now() - 25 * 3600000).toISOString(),
    hoursElapsed: 25,
    status: 'BLOQUE_24H',
    reminderCount: 8,
    blocked: true,
  },
];

export function syncVendorDebtsLiveState(list: VendorDebt[]): VendorDebt[] {
  const now = Date.now();
  return list.map((d) => {
    if (d.status === 'PAYEE') {
      return { ...d, blocked: false };
    }
    const createdMs = Date.parse(d.createdAt || '');
    const computedHours = Number.isFinite(createdMs)
      ? Math.max(0, Math.floor((now - createdMs) / 3600000))
      : Number(d.hoursElapsed || 0);
    const hoursElapsed = Math.max(Number(d.hoursElapsed || 0), computedHours);
    const autoReminders = hoursElapsed >= 6 ? Math.floor((hoursElapsed - 6) / 3) + 1 : 0;
    const reminderCount = Math.max(Number(d.reminderCount || 0), autoReminders);
    const autoBlocked = hoursElapsed >= 24;
    const blocked = Boolean(d.blocked || autoBlocked);
    const status: VendorDebt['status'] = autoBlocked
      ? 'BLOQUE_24H'
      : d.status === 'BLOQUE_24H' && !blocked
        ? 'IMPAYEE'
        : d.status;
    return {
      ...d,
      hoursElapsed,
      reminderCount,
      blocked,
      status,
    };
  });
}

export function getVendorDebts(): VendorDebt[] {
  try {
    const raw = localStorage.getItem('nayopro_vendor_debts');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return syncVendorDebtsLiveState(parsed);
    }
  } catch {
    // fallback
  }
  return syncVendorDebtsLiveState(DEFAULT_DEBTS_SEED);
}

export function saveVendorDebts(list: VendorDebt[]): void {
  localStorage.setItem('nayopro_vendor_debts', JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('nayopro_debts_updated', { detail: list }));
}

export function sendDebt3hReminder(debtId: string): { list: VendorDebt[]; msgText: string; whatsappUrl: string } {
  const current = getVendorDebts();
  let updatedDebt: VendorDebt | null = null;
  const updated = current.map((d) => {
    if (d.id === debtId) {
      const nextCount = (d.reminderCount || 0) + 1;
      const hoursLeft = Math.max(0, 24 - (d.hoursElapsed || 0));
      const nextDebt: VendorDebt = {
        ...d,
        reminderCount: nextCount,
        blocked: d.hoursElapsed >= 24,
        status: d.hoursElapsed >= 24 ? 'BLOQUE_24H' : 'IMPAYEE',
      };
      updatedDebt = nextDebt;
      return nextDebt;
    }
    return d;
  });
  saveVendorDebts(updated);

  const target = updatedDebt || current[0];
  const hoursLeft = Math.max(0, 24 - target.hoursElapsed);
  const msgText = `[NAYO PRO RAPPEL OFFICIEL - DETTE 20%]\nBonjour ${target.vendorName} (${target.vendorMatricule}),\nVotre facture ${target.orderNumber} enregistrée sur NAYO PRO a généré une commission obligatoire de 20% soit ${target.debtUsd} $.\nTemps restant avant blocage automatique : ${hoursLeft} heure(s).\nVeuillez régler via Mobile Money dans l'application et envoyer votre capture pour éviter la suspension de votre boutique.`;
  const cleanPhone = normalizeWaDigits(target.vendorPhone);
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msgText)}` : '';

  return { list: updated, msgText, whatsappUrl };
}

export function clearDebtAndUnblock(debtId: string): VendorDebt[] {
  const current = getVendorDebts();
  const updated = current.map((d) => {
    if (d.id === debtId) {
      return {
        ...d,
        status: 'PAYEE' as const,
        blocked: false,
      };
    }
    return d;
  });
  saveVendorDebts(updated);
  return updated;
}

export function toggleVendorDebtBlock(debtId: string, blocked: boolean): VendorDebt[] {
  const current = getVendorDebts();
  const updated = current.map((d) => {
    if (d.id === debtId) {
      return {
        ...d,
        blocked,
        status: (blocked ? 'BLOQUE_24H' : d.status === 'BLOQUE_24H' ? 'IMPAYEE' : d.status) as VendorDebt['status'],
      };
    }
    return d;
  });
  saveVendorDebts(updated);
  return updated;
}

// -------------------------------------------------------------
// 4. CLAIMS & CENTRE SUMMONS (72h / 7 days)
// -------------------------------------------------------------
export interface NayoClaim {
  id: string;
  clientId: string;
  clientName: string;
  clientPhone: string;
  vendorId: string;
  vendorName: string;
  vendorPhone: string;
  vendorMatricule: string;
  reason: string;
  severity: 'PETITE' | 'GROSSE';
  deadlineHours: number; // 72 or 168
  createdAt: string;
  hoursElapsed: number;
  status: 'OUVERTE' | 'CONVOQUE_AU_CENTRE' | 'RESOLUE' | 'BLOQUEE_AUTO' | 'BAN_DEFINITIF';
  strikesCount: number;
  centreSummonSentAt?: string;
  centreClearedAt?: string;
}

const DEFAULT_CLAIMS_SEED: NayoClaim[] = [
  {
    id: 'claim-1',
    clientId: 'cli-001',
    clientName: 'Madame Patricia Mwamba',
    clientPhone: '+243 810 998 877',
    vendorId: 'v-001',
    vendorName: 'Boutique Exemple Kinshasa',
    vendorPhone: '',
    vendorMatricule: 'NAYO-VD-2025-014',
    reason: 'Article non conforme reçu et refus de remboursement.',
    severity: 'PETITE',
    deadlineHours: 72,
    createdAt: new Date(Date.now() - 20 * 3600000).toISOString(),
    hoursElapsed: 20,
    status: 'OUVERTE',
    strikesCount: 1,
  },
  {
    id: 'claim-2',
    clientId: 'cli-002',
    clientName: 'Entreprise SOGELAC RDC',
    clientPhone: '+243 998 776 655',
    vendorId: 'v-003',
    vendorName: 'Expert Électromécanique Gombe',
    vendorPhone: '+243 840 112 233',
    vendorMatricule: 'NAYO-EX-2025-099',
    reason: 'Non-exécution des travaux payés et fermeture injoignable.',
    severity: 'GROSSE',
    deadlineHours: 168,
    createdAt: new Date(Date.now() - 170 * 3600000).toISOString(),
    hoursElapsed: 170,
    status: 'BLOQUEE_AUTO',
    strikesCount: 2,
    centreSummonSentAt: new Date(Date.now() - 160 * 3600000).toISOString(),
  },
];

export function getNayoClaims(): NayoClaim[] {
  try {
    const raw = localStorage.getItem('nayopro_vendor_claims');
    if (raw) return JSON.parse(raw);
  } catch {
    // fallback
  }
  return DEFAULT_CLAIMS_SEED;
}

export function saveNayoClaims(list: NayoClaim[]): void {
  localStorage.setItem('nayopro_vendor_claims', JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('nayopro_claims_updated', { detail: list }));
}

export function sendCentreSummons(claimId: string): { list: NayoClaim[]; msgText: string; whatsappUrl: string } {
  const current = getNayoClaims();
  let updatedClaim: NayoClaim | null = null;
  const updated = current.map((c) => {
    if (c.id === claimId) {
      const next: NayoClaim = {
        ...c,
        status: 'CONVOQUE_AU_CENTRE' as const,
        centreSummonSentAt: new Date().toISOString(),
      };
      updatedClaim = next;
      return next;
    }
    return c;
  });
  saveNayoClaims(updated);

  const target = updatedClaim || current[0];
  const deadlineDays = target.deadlineHours === 72 ? '3 jours (72h)' : '7 jours (1 semaine)';
  const msgText = `[CONVOCATION OFFICIELLE NAYO PRO - CENTRE DE GESTION]\nBonjour ${target.vendorName} (${target.vendorMatricule}),\nUne réclamation client a été déposée contre vous concernant : "${target.reason}".\nConformément à l'Article 4 des Conditions Générales NAYO PRO, vous devez impérativement passer au Centre NAYO PRO pour régler ce litige dans un délai strict de ${deadlineDays}.\nÀ défaut de comparution dans ce délai, votre boutique sera bloquée automatiquement.`;
  const cleanPhone = normalizeWaDigits(target.vendorPhone);
  const whatsappUrl = cleanPhone ? `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msgText)}` : '';

  return { list: updated, msgText, whatsappUrl };
}

export function resolveClaimAtCentre(claimId: string, matriculeChecked: string): NayoClaim[] {
  const current = getNayoClaims();
  const updated = current.map((c) => {
    if (c.id === claimId) {
      return {
        ...c,
        status: 'RESOLUE' as const,
        centreClearedAt: new Date().toISOString(),
      };
    }
    return c;
  });
  saveNayoClaims(updated);
  return updated;
}

export function applyPermanentBanToClaim(claimId: string): NayoClaim[] {
  const current = getNayoClaims();
  const updated = current.map((c) => {
    if (c.id === claimId) {
      return {
        ...c,
        status: 'BAN_DEFINITIF' as const,
        strikesCount: 3,
      };
    }
    return c;
  });
  saveNayoClaims(updated);
  return updated;
}

// -------------------------------------------------------------
// 5. CIEL OUVERT OPEN SKY LIVE & TABLES
// -------------------------------------------------------------
export interface CielOuvertSessionState {
  active: boolean;
  scheduledAt?: string;
  tablePrices: {
    table2h: number;
    table6h: number;
    table10h: number;
    table24h: number;
    tableHalfDay?: number;
    table1Day?: number;
  };
}

export function getCielOuvertSessionState(): CielOuvertSessionState {
  const active = localStorage.getItem('nayopro_ciel_ouvert_active') === 'true';
  const scheduledAt = localStorage.getItem('nayopro_ciel_ouvert_scheduled') || undefined;
  let tablePrices: CielOuvertSessionState['tablePrices'] = {
    table2h: 5,
    table6h: 12,
    table10h: 20,
    table24h: 35,
    tableHalfDay: 12,
    table1Day: 35,
  };
  try {
    const rawPrices = localStorage.getItem('nayopro_ciel_ouvert_prices');
    if (rawPrices) {
      const parsed = JSON.parse(rawPrices) as Partial<CielOuvertSessionState['tablePrices']>;
      tablePrices = {
        table2h: parsed.table2h ?? 5,
        table6h: parsed.table6h ?? parsed.tableHalfDay ?? 12,
        table10h: parsed.table10h ?? 20,
        table24h: parsed.table24h ?? parsed.table1Day ?? 35,
        tableHalfDay: parsed.table6h ?? parsed.tableHalfDay ?? 12,
        table1Day: parsed.table24h ?? parsed.table1Day ?? 35,
      };
    }
  } catch {
    // fallback
  }
  return { active, scheduledAt, tablePrices };
}

export function setCielOuvertSessionState(state: Partial<CielOuvertSessionState>): CielOuvertSessionState {
  const current = getCielOuvertSessionState();
  const next = { ...current, ...state };
  localStorage.setItem('nayopro_ciel_ouvert_active', String(next.active));
  if (next.scheduledAt) localStorage.setItem('nayopro_ciel_ouvert_scheduled', next.scheduledAt);
  else localStorage.removeItem('nayopro_ciel_ouvert_scheduled');
  localStorage.setItem('nayopro_ciel_ouvert_prices', JSON.stringify(next.tablePrices));
  window.dispatchEvent(new CustomEvent('nayopro_ciel_ouvert_updated', { detail: next }));
  return next;
}

// -------------------------------------------------------------
// 6. GLOBAL LIVE CONTROLS (PRIX, TAUX, COMMISSIONS, CONDITIONS)
// -------------------------------------------------------------
export interface GlobalAdminControls {
  // Subscriptions CDF
  priceExpertCdf: number;
  priceVendeurCdf: number;
  priceFournisseurCdf: number;
  priceEntrepriseCdf: number;
  // Ciel Ouvert USD (4 formules: 2h, 6h, 10h, 24h)
  cielOuvertPrice2hUsd: number;
  cielOuvertPrice6hUsd: number;
  cielOuvertPrice10hUsd: number;
  cielOuvertPrice24hUsd: number;
  cielOuvertPriceHalfDayUsd: number;
  cielOuvertPrice1DayUsd: number;
  // Rates & Commission
  tauxUSD: number;
  tauxEUR: number;
  commissionPercent: number; // default 20
  // Messages & Notices
  reminderNoticeTemplate: string;
  protectionNoticeText: string;
  updatedAt: string;
}

export const DEFAULT_ADMIN_CONTROLS: GlobalAdminControls = {
  priceExpertCdf: 10000,
  priceVendeurCdf: 10000,
  priceFournisseurCdf: 15000,
  priceEntrepriseCdf: 25000,
  cielOuvertPrice2hUsd: 5,
  cielOuvertPrice6hUsd: 12,
  cielOuvertPrice10hUsd: 20,
  cielOuvertPrice24hUsd: 35,
  cielOuvertPriceHalfDayUsd: 12,
  cielOuvertPrice1DayUsd: 35,
  tauxUSD: 2300,
  tauxEUR: 2650,
  commissionPercent: 20,
  reminderNoticeTemplate:
    'Rappel NAYO PRO : Vous avez une commission de 20% à régler sous 24h pour éviter le blocage de votre boutique.',
  protectionNoticeText:
    'Paye par NAYO PRO = Tu es protégé à 100%. Paye dehors = C’est ton risque, NAYO PRO ne peut pas intervenir.',
  updatedAt: new Date().toISOString(),
};

export function getGlobalAdminControls(): GlobalAdminControls {
  try {
    const raw = localStorage.getItem('nayopro_global_admin_controls');
    if (raw) {
      const parsed = JSON.parse(raw) as GlobalAdminControls;
      return {
        ...DEFAULT_ADMIN_CONTROLS,
        ...parsed,
        cielOuvertPrice2hUsd: parsed.cielOuvertPrice2hUsd ?? 5,
        cielOuvertPrice6hUsd: parsed.cielOuvertPrice6hUsd ?? parsed.cielOuvertPriceHalfDayUsd ?? 12,
        cielOuvertPrice10hUsd: parsed.cielOuvertPrice10hUsd ?? 20,
        cielOuvertPrice24hUsd: parsed.cielOuvertPrice24hUsd ?? parsed.cielOuvertPrice1DayUsd ?? 35,
        commissionPercent: parsed.commissionPercent === 15 ? 20 : parsed.commissionPercent ?? 20,
        reminderNoticeTemplate: (parsed.reminderNoticeTemplate || DEFAULT_ADMIN_CONTROLS.reminderNoticeTemplate).replace(/15%/g, '20%'),
      };
    }
  } catch {
    // fallback
  }
  return DEFAULT_ADMIN_CONTROLS;
}

export async function saveGlobalAdminControls(
  controls: Partial<GlobalAdminControls>
): Promise<GlobalAdminControls> {
  const current = getGlobalAdminControls();
  const next: GlobalAdminControls = {
    ...current,
    ...controls,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem('nayopro_global_admin_controls', JSON.stringify(next));

  // Also sync to Ciel Ouvert prices
  setCielOuvertSessionState({
    tablePrices: {
      table2h: next.cielOuvertPrice2hUsd,
      table6h: next.cielOuvertPrice6hUsd,
      table10h: next.cielOuvertPrice10hUsd,
      table24h: next.cielOuvertPrice24hUsd,
      tableHalfDay: next.cielOuvertPrice6hUsd,
      table1Day: next.cielOuvertPrice24hUsd,
    },
  });

  // Save to Firestore settings/app doc
  try {
    await saveAppSettingsDocOnline(
      {
        tauxUSD: next.tauxUSD,
        tauxEUR: next.tauxEUR,
        priceExpertCdf: next.priceExpertCdf,
        priceVendeurCdf: next.priceVendeurCdf,
        priceFournisseurCdf: next.priceFournisseurCdf,
        priceEntrepriseCdf: next.priceEntrepriseCdf,
      },
      { requireGoogleAuth: false }
    ).catch(() => {});
  } catch {
    // offline safe
  }

  window.dispatchEvent(new CustomEvent('nayopro_controls_updated', { detail: next }));
  return next;
}

// -------------------------------------------------------------
// 7. ADMIN FULL POWER CRUD HELPERS (VOIR, MODIFIER, ÉCRIRE, AJOUTER, SUPPRIMER, ANNULER)
// -------------------------------------------------------------

export function upsertKycSubmission(item: KycSubmission): KycSubmission[] {
  const current = getKycSubmissions();
  const exists = current.some((k) => k.id === item.id);
  const updated = exists ? current.map((k) => (k.id === item.id ? item : k)) : [item, ...current];
  saveKycSubmissions(updated);
  if (item.isWalletActivated && item.phone) {
    try {
      const walletsRaw = localStorage.getItem('nayopro_vendor_wallets');
      const wallets = walletsRaw ? JSON.parse(walletsRaw) : {};
      wallets[item.phone.replace(/\D/g, '')] = {
        activated: true,
        walletNumber: item.phone,
        matricule: item.matricule,
        vendorName: item.fullName,
        activatedAt: new Date().toISOString(),
      };
      localStorage.setItem('nayopro_vendor_wallets', JSON.stringify(wallets));
    } catch {
      // ignore
    }
  }
  return updated;
}

export function deleteKycSubmission(kycId: string): KycSubmission[] {
  const updated = getKycSubmissions().filter((k) => k.id !== kycId);
  saveKycSubmissions(updated);
  return updated;
}

export function cancelKycSubmission(kycId: string): KycSubmission[] {
  return rejectVendorKycDossier(kycId, 'Annulé par l’Administrateur');
}

export function upsertPaymentCapture(item: PaymentCapture): PaymentCapture[] {
  const current = getPaymentCaptures();
  const exists = current.some((c) => c.id === item.id);
  const updated = exists ? current.map((c) => (c.id === item.id ? item : c)) : [item, ...current];
  savePaymentCaptures(updated);
  return updated;
}

export function deletePaymentCapture(captureId: string): PaymentCapture[] {
  const updated = getPaymentCaptures().filter((c) => c.id !== captureId);
  savePaymentCaptures(updated);
  return updated;
}

export function cancelPaymentCapture(captureId: string): PaymentCapture[] {
  return rejectPaymentCapture(captureId, 'Annulé par l’Administrateur');
}

export function upsertVendorDebt(item: VendorDebt): VendorDebt[] {
  const current = getVendorDebts();
  const exists = current.some((d) => d.id === item.id);
  const updated = syncVendorDebtsLiveState(
    exists ? current.map((d) => (d.id === item.id ? item : d)) : [item, ...current]
  );
  saveVendorDebts(updated);
  return updated;
}

export function deleteVendorDebt(debtId: string): VendorDebt[] {
  const updated = getVendorDebts().filter((d) => d.id !== debtId);
  saveVendorDebts(updated);
  return updated;
}

export function cancelVendorDebt(debtId: string): VendorDebt[] {
  return clearDebtAndUnblock(debtId);
}

export function upsertNayoClaim(item: NayoClaim): NayoClaim[] {
  const current = getNayoClaims();
  const exists = current.some((c) => c.id === item.id);
  const updated = exists ? current.map((c) => (c.id === item.id ? item : c)) : [item, ...current];
  saveNayoClaims(updated);
  return updated;
}

export function deleteNayoClaim(claimId: string): NayoClaim[] {
  const updated = getNayoClaims().filter((c) => c.id !== claimId);
  saveNayoClaims(updated);
  return updated;
}

export function cancelNayoClaim(claimId: string): NayoClaim[] {
  const updated = getNayoClaims().map((c) =>
    c.id === claimId ? { ...c, status: 'RESOLUE' as const, centreClearedAt: new Date().toISOString() } : c
  );
  saveNayoClaims(updated);
  return updated;
}

// -------------------------------------------------------------
// 8. CIEL OUVERT VENDORS & TABLES CRUD
// -------------------------------------------------------------
export interface CielOuvertVendorRecord {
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
  status: 'ACTIF' | 'EN ATTENTE' | 'ANNULE';
}

const DEFAULT_CIEL_OUVERT_VENDORS_SEED: CielOuvertVendorRecord[] = [
  {
    id: 'co-v1',
    name: 'Boutique Maman Ngwasuma',
    tableType: 'Table 1 Jour',
    tablePriceUsd: 25,
    tradeKind: 'ACHETER',
    commune: 'Gombe · Kinshasa',
    whatsapp: '',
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
    whatsapp: '',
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
    whatsapp: '',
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

export function getCielOuvertVendors(): CielOuvertVendorRecord[] {
  try {
    const raw = localStorage.getItem('nayopro_ciel_ouvert_vendors');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return DEFAULT_CIEL_OUVERT_VENDORS_SEED;
}

export function saveCielOuvertVendors(list: CielOuvertVendorRecord[]): void {
  localStorage.setItem('nayopro_ciel_ouvert_vendors', JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('nayopro_ciel_ouvert_vendors_updated', { detail: list }));
}

export function upsertCielOuvertVendor(item: CielOuvertVendorRecord): CielOuvertVendorRecord[] {
  const current = getCielOuvertVendors();
  const exists = current.some((v) => v.id === item.id);
  const updated = exists ? current.map((v) => (v.id === item.id ? item : v)) : [item, ...current];
  saveCielOuvertVendors(updated);
  return updated;
}

export function deleteCielOuvertVendor(id: string): CielOuvertVendorRecord[] {
  const updated = getCielOuvertVendors().filter((v) => v.id !== id);
  saveCielOuvertVendors(updated);
  return updated;
}

export function cancelCielOuvertVendor(id: string): CielOuvertVendorRecord[] {
  const updated = getCielOuvertVendors().map((v) =>
    v.id === id ? { ...v, status: 'ANNULE' as const } : v
  );
  saveCielOuvertVendors(updated);
  return updated;
}

// -------------------------------------------------------------
// 9. ADMIN-REGISTERED ACCOUNTS (CLIENT / VENDEUR / FOURNISSEUR / EXPERT / ENTREPRISE)
// -------------------------------------------------------------
export type AdminAccountRoleType = 'ENTREPRISE' | 'CLIENT' | 'VENDEUR' | 'FOURNISSEUR' | 'EXPERT';

export interface AdminRegisteredAccount {
  id: string;
  roleType: AdminAccountRoleType;
  name: string;
  phone: string;
  email?: string;
  category: string;
  province: string;
  commune: string;
  address?: string;
  matricule: string;
  secretCode: string;
  status: 'ACTIF' | 'EN ATTENTE' | 'BLOQUÉ' | 'ANNULÉ';
  walletActivated: boolean;
  notes?: string;
  createdAt: string;
}

export function generateMatriculeForRole(roleType: AdminAccountRoleType): string {
  const prefix =
    roleType === 'CLIENT'
      ? 'NAYO-CL'
      : roleType === 'EXPERT'
        ? 'NAYO-EX'
        : roleType === 'VENDEUR'
          ? 'NAYO-VD'
          : roleType === 'FOURNISSEUR'
            ? 'NAYO-FO'
            : 'NAYO-EN';
  const year = new Date().getFullYear();
  const num = String(Math.floor(100 + Math.random() * 900));
  return `${prefix}-${year}-${num}`;
}

export function getAdminRegisteredAccounts(): AdminRegisteredAccount[] {
  try {
    const raw = localStorage.getItem('nayopro_admin_registered_accounts');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

export function saveAdminRegisteredAccounts(list: AdminRegisteredAccount[]): void {
  localStorage.setItem('nayopro_admin_registered_accounts', JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('nayopro_admin_accounts_updated', { detail: list }));
}

export function upsertAdminRegisteredAccount(account: AdminRegisteredAccount): AdminRegisteredAccount[] {
  const current = getAdminRegisteredAccounts();
  const exists = current.some((a) => a.id === account.id);
  const updated = exists ? current.map((a) => (a.id === account.id ? account : a)) : [account, ...current];
  saveAdminRegisteredAccounts(updated);

  // Synchroniser automatiquement avec le Wallet/KYC si activé
  if (account.roleType !== 'CLIENT') {
    const kycRole: KycSubmission['role'] = account.roleType;
    const existingKycs = getKycSubmissions();
    const matchedKyc = existingKycs.find(
      (k) => k.id === `kyc-${account.id}` || k.matricule === account.matricule
    );
    const nextKyc: KycSubmission = {
      id: matchedKyc?.id || `kyc-${account.id}`,
      userId: account.id,
      fullName: account.name,
      role: kycRole,
      phone: account.phone,
      email: account.email,
      province: account.province,
      commune: account.commune,
      quartier: account.address || account.commune,
      addressExact: account.address || account.commune,
      matricule: account.matricule,
      idCardPhotoUrl:
        matchedKyc?.idCardPhotoUrl ||
        'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=600&q=80',
      avatarUrl: matchedKyc?.avatarUrl,
      tradeProfession: account.category,
      submittedAt: account.createdAt,
      status: account.status === 'ACTIF' ? 'VALIDE' : account.status === 'ANNULÉ' || account.status === 'BLOQUÉ' ? 'REJETE' : 'EN_ATTENTE',
      activatedWalletNumber: account.walletActivated ? account.phone : undefined,
      isWalletActivated: account.walletActivated,
    };
    upsertKycSubmission(nextKyc);
  }
  return updated;
}

export function deleteAdminRegisteredAccount(id: string, phone?: string): AdminRegisteredAccount[] {
  const targetNorm = phone ? normalizeWaDigits(phone) : '';
  const updated = getAdminRegisteredAccounts().filter((a) => {
    if (a.id === id) return false;
    if (targetNorm.length >= 8 && normalizeWaDigits(a.phone) === targetNorm) return false;
    return true;
  });
  saveAdminRegisteredAccounts(updated);
  return updated;
}

export function cancelAdminRegisteredAccount(id: string): AdminRegisteredAccount[] {
  const updated = getAdminRegisteredAccounts().map((a) =>
    a.id === id ? { ...a, status: 'ANNULÉ' as const, walletActivated: false } : a
  );
  saveAdminRegisteredAccounts(updated);
  return updated;
}

// -------------------------------------------------------------
// 10. COMMANDES ADMIN CRUD (MARCHÉ + DEVIS + FACTURES)
// -------------------------------------------------------------
export interface AdminOrderRecord {
  id: string;
  orderNumber: string;
  clientName: string;
  clientPhone: string;
  vendorName: string;
  vendorPhone: string;
  itemName: string;
  quantity: number;
  amountUsd: number;
  amountCdf: number;
  paymentMode: 'NAYO PRO (Protégé 20%)' | 'Ciel Ouvert (0%)' | 'À la livraison';
  status: 'EN ATTENTE' | 'CONFIRMÉE' | 'EN LIVRAISON' | 'LIVRÉE' | 'ANNULÉE';
  createdAt: string;
  note?: string;
}

const DEFAULT_ADMIN_ORDERS_SEED: AdminOrderRecord[] = [
  {
    id: 'ord-1',
    orderNumber: 'CMD-NAYO-049',
    clientName: 'Merveille Tshimanga',
    clientPhone: '+243 897 112 233',
    vendorName: 'Quincaillerie Centrale Kinshasa',
    vendorPhone: '',
    itemName: 'Lot 20 Sacs Ciment Portland 50kg',
    quantity: 20,
    amountUsd: 160,
    amountCdf: 368000,
    paymentMode: 'NAYO PRO (Protégé 20%)',
    status: 'CONFIRMÉE',
    createdAt: new Date(Date.now() - 2 * 3600000).toISOString(),
    note: 'Livraison Gombe',
  },
  {
    id: 'ord-2',
    orderNumber: 'CMD-NAYO-050',
    clientName: 'Papa Jonas Lukusa',
    clientPhone: '+243 815 442 990',
    vendorName: 'Boutique Maman Ngwasuma',
    vendorPhone: '',
    itemName: 'Robe Wax Royale Originale',
    quantity: 2,
    amountUsd: 70,
    amountCdf: 161000,
    paymentMode: 'Ciel Ouvert (0%)',
    status: 'EN ATTENTE',
    createdAt: new Date(Date.now() - 45 * 60000).toISOString(),
  },
];

export function getAdminOrders(): AdminOrderRecord[] {
  try {
    const raw = localStorage.getItem('nayopro_admin_orders');
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return DEFAULT_ADMIN_ORDERS_SEED;
}

export function saveAdminOrders(list: AdminOrderRecord[]): void {
  localStorage.setItem('nayopro_admin_orders', JSON.stringify(list));
  window.dispatchEvent(new CustomEvent('nayopro_admin_orders_updated', { detail: list }));
}

export function upsertAdminOrder(order: AdminOrderRecord): AdminOrderRecord[] {
  const current = getAdminOrders();
  const exists = current.some((o) => o.id === order.id);
  const updated = exists ? current.map((o) => (o.id === order.id ? order : o)) : [order, ...current];
  saveAdminOrders(updated);
  return updated;
}

export function deleteAdminOrder(id: string): AdminOrderRecord[] {
  const updated = getAdminOrders().filter((o) => o.id !== id);
  saveAdminOrders(updated);
  return updated;
}

export function cancelAdminOrder(id: string): AdminOrderRecord[] {
  const updated = getAdminOrders().map((o) =>
    o.id === id ? { ...o, status: 'ANNULÉE' as const } : o
  );
  saveAdminOrders(updated);
  return updated;
}

// -------------------------------------------------------------
// 11. NAYO PRO TV / VEILLE ADMIN CONFIG
// -------------------------------------------------------------
export interface NayoTvAdminConfig {
  headline: string;
  tickerText: string;
  standbySeconds: number;
  autoPlayVideos: boolean;
  showSubscriptionsBar: boolean;
  updatedAt: string;
}

const DEFAULT_TV_CONFIG: NayoTvAdminConfig = {
  headline: 'NAYO PRO TV · Chaîne Officielle Construction, Experts & Commerce RDC',
  tickerText: 'Payez par NAYO PRO = Protégé à 100% · Commandez vos Experts et Matériaux en toute sécurité.',
  standbySeconds: 30,
  autoPlayVideos: true,
  showSubscriptionsBar: true,
  updatedAt: new Date().toISOString(),
};

export function getNayoTvConfig(): NayoTvAdminConfig {
  try {
    const raw = localStorage.getItem('nayopro_tv_admin_config');
    if (raw) {
      return { ...DEFAULT_TV_CONFIG, ...JSON.parse(raw) };
    }
  } catch {
    // fallback
  }
  return DEFAULT_TV_CONFIG;
}

export function saveNayoTvConfig(cfg: Partial<NayoTvAdminConfig>): NayoTvAdminConfig {
  const next: NayoTvAdminConfig = {
    ...getNayoTvConfig(),
    ...cfg,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem('nayopro_tv_admin_config', JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('nayopro_tv_config_updated', { detail: next }));
  return next;
}

// -------------------------------------------------------------
// 12. SLOGAN DÉFILANT ACCUEIL PUBLIC (ADMIN PRIX + TAUX)
// -------------------------------------------------------------
export const DEFAULT_OFFICIAL_SLOGAN = "L'EXPERTISE SANS FRONTIÈRES";

export function getCustomSlogan(): string {
  try {
    const raw = localStorage.getItem('nayopro_custom_slogan');
    if (raw && raw.trim().length > 0) {
      return raw.trim();
    }
  } catch {
    // fallback
  }
  return DEFAULT_OFFICIAL_SLOGAN;
}

export function saveCustomSlogan(slogan: string): string {
  const clean = (slogan || '').trim() || DEFAULT_OFFICIAL_SLOGAN;
  try {
    localStorage.setItem('nayopro_custom_slogan', clean);
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nayopro_slogan_updated', { detail: clean }));
  }
  return clean;
}

export function resolveEffectiveSlogan(lang: string = 'fr'): string {
  const current = getCustomSlogan();
  // Si le slogan est celui par défaut (ou vide), conserver les traductions officielles
  if (
    !current ||
    current.trim().toUpperCase() === DEFAULT_OFFICIAL_SLOGAN.toUpperCase()
  ) {
    switch (lang) {
      case 'ln':
        return 'BOYEBI KOZANGA NDELO';
      case 'en':
        return 'EXPERTISE WITHOUT BORDERS';
      case 'sw':
        return 'UTAALAMU BILA MIPAKA';
      case 'pt':
        return 'EXPERIÊNCIA SEM FRONTEIRAS';
      case 'es':
        return 'EXPERIENCIA SIN FRONTERAS';
      case 'fr':
      default:
        return DEFAULT_OFFICIAL_SLOGAN;
    }
  }
  // Slogan personnalisé défini par l'Admin : affiché mot pour mot tel qu'écrit
  return current;
}

// -------------------------------------------------------------
// 13. ESPACE FÊTES ET ANNONCES (ADMIN PRIX + TAUX & ACCUEIL)
// -------------------------------------------------------------
export type FestiveEventType = 'NOEL' | 'NOUVEL_AN' | 'ANNIVERSAIRE' | 'ANNONCE_SIMPLE';
export type FestiveColorTheme = 'BLEU_NAYOPRO' | 'ROUGE_NOEL' | 'OR_NOUVEL_AN' | 'VERT';

export interface FestiveAnnouncementConfig {
  enabled: boolean;
  text: string;
  type: FestiveEventType;
  color: FestiveColorTheme;
  updatedAt: string;
}

export const FESTIVE_ANNOUNCEMENT_MAX_LENGTH = 200;

export const DEFAULT_FESTIVE_ANNOUNCEMENT: FestiveAnnouncementConfig = {
  enabled: false,
  text: '',
  type: 'ANNONCE_SIMPLE',
  color: 'BLEU_NAYOPRO',
  updatedAt: '',
};

const LS_FESTIVE_ANNOUNCEMENT_KEY = 'nayopro_festive_announcement';
const FESTIVE_EVENT_TYPES: FestiveEventType[] = ['NOEL', 'NOUVEL_AN', 'ANNIVERSAIRE', 'ANNONCE_SIMPLE'];
const FESTIVE_COLOR_THEMES: FestiveColorTheme[] = ['BLEU_NAYOPRO', 'ROUGE_NOEL', 'OR_NOUVEL_AN', 'VERT'];

function normalizeFestiveAnnouncement(raw: unknown): FestiveAnnouncementConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_FESTIVE_ANNOUNCEMENT };
  }
  const obj = raw as Record<string, unknown>;
  const rawType = String(obj.type || 'ANNONCE_SIMPLE') as FestiveEventType;
  const rawColor = String(obj.color || 'BLEU_NAYOPRO') as FestiveColorTheme;
  return {
    enabled: Boolean(obj.enabled),
    text: String(obj.text || '').trim().slice(0, FESTIVE_ANNOUNCEMENT_MAX_LENGTH),
    type: FESTIVE_EVENT_TYPES.includes(rawType) ? rawType : 'ANNONCE_SIMPLE',
    color: FESTIVE_COLOR_THEMES.includes(rawColor) ? rawColor : 'BLEU_NAYOPRO',
    updatedAt: String(obj.updatedAt || ''),
  };
}

export function getFestiveAnnouncement(): FestiveAnnouncementConfig {
  try {
    const raw = localStorage.getItem(LS_FESTIVE_ANNOUNCEMENT_KEY);
    if (raw) {
      return normalizeFestiveAnnouncement(JSON.parse(raw));
    }
  } catch {
    // fallback
  }
  return { ...DEFAULT_FESTIVE_ANNOUNCEMENT };
}

export function saveFestiveAnnouncement(
  config: Partial<FestiveAnnouncementConfig>
): FestiveAnnouncementConfig {
  const current = getFestiveAnnouncement();
  const next = normalizeFestiveAnnouncement({
    ...current,
    ...config,
    updatedAt: new Date().toISOString(),
  });
  try {
    localStorage.setItem(LS_FESTIVE_ANNOUNCEMENT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('nayopro_festive_announcement_updated', { detail: next }));
  }
  // Synchronisation Firestore (parametres/fetes_annonces) pour les visiteurs publics
  try {
    const refDoc = doc(firestoreDb, 'parametres', 'fetes_annonces');
    void setDoc(refDoc, {
      id: 'fetes_annonces',
      enabled: next.enabled,
      text: next.text,
      type: next.type,
      color: next.color,
      updatedAt: next.updatedAt,
    }).catch((err) => {
      console.warn('Firestore fetes_annonces save notice:', err);
    });
  } catch {
    // offline safe
  }
  return next;
}

export function subscribeFestiveAnnouncementOnline(
  onUpdate: (config: FestiveAnnouncementConfig) => void
): () => void {
  try {
    const refDoc = doc(firestoreDb, 'parametres', 'fetes_annonces');
    return onSnapshot(
      refDoc,
      (snap) => {
        if (!snap.exists()) return;
        const remote = normalizeFestiveAnnouncement(snap.data());
        const local = getFestiveAnnouncement();
        if (!local.updatedAt || (remote.updatedAt && remote.updatedAt >= local.updatedAt)) {
          try {
            localStorage.setItem(LS_FESTIVE_ANNOUNCEMENT_KEY, JSON.stringify(remote));
          } catch {
            // ignore
          }
          onUpdate(remote);
        }
      },
      (err) => {
        console.warn('Firestore fetes_annonces listener notice:', err);
      }
    );
  } catch {
    return () => {};
  }
}



