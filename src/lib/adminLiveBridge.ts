/**
 * NAYO PRO - Central Admin Live Bridge & Communication Hub
 * Connects all user submissions (KYC, payment captures, 15% debts, claims, Ciel Ouvert tables)
 * to the Founder Administrator Dashboard (dimbelejeremie50@gmail.com) in real-time.
 */

import { doc, getDoc, onSnapshot, setDoc, updateDoc } from 'firebase/firestore';
import { firestoreDb } from './firebase.ts';
import { fetchAppSettingsDocOnline, saveAppSettingsDocOnline } from './firestoreSync.ts';
import type { AppSettingsConfig } from '../types.ts';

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
    phone: '+243 821 338 794',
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
    vendorPhone: '+243 821 338 794',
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
  const msgText = `[NAYO PRO RAPPEL OFFICIEL - DETTE 20%]\nBonjour ${target.vendorName} (${target.vendorMatricule}),\nVotre facture ${target.orderNumber} enregistrée sur NAYO PRO a généré une commission obligatoire de 20% soit ${target.debtUsd} $.\nTemps restant avant blocage automatique : ${hoursLeft} heure(s).\nVeuillez régler via Mobile Money sur le numéro officiel NAYO PRO (+243 821 338 794) et envoyer votre capture dans l'application pour éviter la suspension de votre boutique.`;
  const cleanPhone = target.vendorPhone.replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msgText)}`;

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
    vendorPhone: '+243 821 338 794',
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
  const cleanPhone = target.vendorPhone.replace(/\D/g, '');
  const whatsappUrl = `https://wa.me/${cleanPhone}?text=${encodeURIComponent(msgText)}`;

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
    tableHalfDay: number;
    table1Day: number;
  };
}

export function getCielOuvertSessionState(): CielOuvertSessionState {
  const active = localStorage.getItem('nayopro_ciel_ouvert_active') === 'true';
  const scheduledAt = localStorage.getItem('nayopro_ciel_ouvert_scheduled') || undefined;
  let tablePrices = { table2h: 10, tableHalfDay: 15, table1Day: 25 };
  try {
    const rawPrices = localStorage.getItem('nayopro_ciel_ouvert_prices');
    if (rawPrices) tablePrices = JSON.parse(rawPrices);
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
  // Ciel Ouvert USD
  cielOuvertPrice2hUsd: number;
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
  cielOuvertPrice2hUsd: 10,
  cielOuvertPriceHalfDayUsd: 15,
  cielOuvertPrice1DayUsd: 25,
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
      tableHalfDay: next.cielOuvertPriceHalfDayUsd,
      table1Day: next.cielOuvertPrice1DayUsd,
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
