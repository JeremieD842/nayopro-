import { BRAND_INFO } from '../data/kinshasaData.ts';
import type { AccountCategory, PaymentOperator, UserAccount } from '../types.ts';

export type SubscriptionPlanId = '1J' | '4J' | '1S' | '1M';

export interface SubscriptionPlanDef {
  id: SubscriptionPlanId;
  label: string;
  shortLabel: string;
  durationHours: number;
  durationMs: number;
  badge: string;
  description: string;
}

export const SUBSCRIPTION_PLANS: SubscriptionPlanDef[] = [
  {
    id: '1J',
    label: 'Abonnement 1 Jour (24 heures)',
    shortLabel: '1 Jour · 24h',
    durationHours: 24,
    durationMs: 24 * 60 * 60 * 1000,
    badge: '24 HEURES EXACTES',
    description: 'Activé maintenant → expire demain à la même heure exacte.',
  },
  {
    id: '4J',
    label: 'Abonnement 4 Jours',
    shortLabel: '4 Jours · 96h',
    durationHours: 96,
    durationMs: 4 * 24 * 60 * 60 * 1000,
    badge: '4 JOURS COMPLETS',
    description: '96 heures exactes à compter de la seconde d’activation.',
  },
  {
    id: '1S',
    label: 'Abonnement 1 Semaine (7 Jours)',
    shortLabel: '1 Semaine · 7 Jours',
    durationHours: 168,
    durationMs: 7 * 24 * 60 * 60 * 1000,
    badge: '7 JOURS EXACTES',
    description: '168 heures complètes sans interruption.',
  },
  {
    id: '1M',
    label: 'Abonnement 1 Mois (30 Jours)',
    shortLabel: '1 Mois · 30 Jours',
    durationHours: 720,
    durationMs: 30 * 24 * 60 * 60 * 1000,
    badge: '30 JOURS COMPLETS',
    description: '720 heures complètes avec visibilité maximale.',
  },
];

export type FourPlanPriceMatrix = Record<AccountCategory, Record<SubscriptionPlanId, number>>;

export const DEFAULT_FOUR_PLAN_PRICING: FourPlanPriceMatrix = {
  EXPERT: { '1J': 500, '4J': 1500, '1S': 3000, '1M': 10000 },
  VENDEUR: { '1J': 500, '4J': 1500, '1S': 3000, '1M': 10000 },
  FOURNISSEUR: { '1J': 1000, '4J': 2500, '1S': 5000, '1M': 15000 },
  ENTREPRISE: { '1J': 1500, '4J': 4000, '1S': 8000, '1M': 25000 },
};

export interface PawaPayConfigState {
  mode: 'MANUEL' | 'PAWAPAY_AUTO';
  apiToken: string;
  merchantId: string;
  updatedAt: string;
}

export const DEFAULT_PAWAPAY_CONFIG: PawaPayConfigState = {
  mode: 'MANUEL',
  apiToken: '[EN ATTENTE]',
  merchantId: '[EN ATTENTE]',
  updatedAt: new Date().toISOString(),
};

export interface UserSubscriptionRecord {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  accountCategory: AccountCategory;
  planId: SubscriptionPlanId;
  planLabel: string;
  amountCdf: number;
  activatedAt: string;
  expiresAt: string;
  status: 'ACTIF' | 'EXPIRÉ' | 'BLOQUÉ';
  paymentMode: 'PAWAPAY_AUTO' | 'MANUEL_REFERENCE';
  operator: PaymentOperator;
  transactionRef: string;
  invoiceId: string;
}

export interface ManualSubscriptionRequest {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  accountCategory: AccountCategory;
  planId: SubscriptionPlanId;
  planLabel: string;
  amountCdf: number;
  operator: PaymentOperator;
  smsReference: string;
  screenshotUrl?: string;
  status: 'EN ATTENTE DE VÉRIFICATION' | 'ACTIF' | 'REJETÉ';
  submittedAt: string;
  activatedAt?: string;
  expiresAt?: string;
  invoiceId?: string;
  rejectionReason?: string;
}

export interface SubscriptionInvoice {
  id: string;
  invoiceNumber: string;
  userId: string;
  userName: string;
  userPhone: string;
  accountCategory: AccountCategory;
  planId: SubscriptionPlanId;
  planLabel: string;
  amountCdf: number;
  activatedAt: string;
  expiresAt: string;
  operator: PaymentOperator;
  transactionRef: string;
  paymentMode: 'PAWAPAY_AUTO' | 'MANUEL_REFERENCE';
  issuedAt: string;
}

export interface AdminSubNotification {
  id: string;
  requestId: string;
  title: string;
  message: string;
  userName: string;
  userPhone: string;
  planLabel: string;
  amountCdf: number;
  operator: PaymentOperator;
  smsReference: string;
  createdAt: string;
  read: boolean;
}

export const SUBSCRIPTION_SYSTEM_EVENT = 'nayopro_subscription_system_updated';

const LS_4PLAN_PRICING = 'nayopro_4plans_pricing_v1';
const LS_PAWAPAY_CFG = 'nayopro_pawapay_config_v1';
const LS_USER_SUBS = 'nayopro_user_subscriptions_v1';
const LS_MANUAL_REQUESTS = 'nayopro_manual_sub_requests_v1';
const LS_INVOICES = 'nayopro_subscription_invoices_v1';
const LS_ADMIN_NOTIFS = 'nayopro_admin_sub_notifications_v1';

function emitSubscriptionUpdate(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(SUBSCRIPTION_SYSTEM_EVENT));
  }
}

export function getPlanDef(planId?: string): SubscriptionPlanDef {
  return SUBSCRIPTION_PLANS.find((p) => p.id === planId) || SUBSCRIPTION_PLANS[2];
}

export function getFourPlanPricing(): FourPlanPriceMatrix {
  try {
    const raw = localStorage.getItem(LS_4PLAN_PRICING);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FourPlanPriceMatrix>;
      return {
        EXPERT: { ...DEFAULT_FOUR_PLAN_PRICING.EXPERT, ...(parsed.EXPERT || {}) },
        VENDEUR: { ...DEFAULT_FOUR_PLAN_PRICING.VENDEUR, ...(parsed.VENDEUR || {}) },
        FOURNISSEUR: { ...DEFAULT_FOUR_PLAN_PRICING.FOURNISSEUR, ...(parsed.FOURNISSEUR || {}) },
        ENTREPRISE: { ...DEFAULT_FOUR_PLAN_PRICING.ENTREPRISE, ...(parsed.ENTREPRISE || {}) },
      };
    }
  } catch {
    // fallback
  }
  return DEFAULT_FOUR_PLAN_PRICING;
}

export function saveFourPlanPricing(next: FourPlanPriceMatrix): FourPlanPriceMatrix {
  localStorage.setItem(LS_4PLAN_PRICING, JSON.stringify(next));
  emitSubscriptionUpdate();
  return next;
}

export function getFourPlanPrice(category: AccountCategory, planId: SubscriptionPlanId): number {
  const matrix = getFourPlanPricing();
  return matrix[category]?.[planId] ?? DEFAULT_FOUR_PLAN_PRICING.EXPERT[planId] ?? 3000;
}

export function getPawaPayConfig(): PawaPayConfigState {
  try {
    const raw = localStorage.getItem(LS_PAWAPAY_CFG);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PawaPayConfigState>;
      return {
        mode: parsed.mode === 'PAWAPAY_AUTO' ? 'PAWAPAY_AUTO' : 'MANUEL',
        apiToken: typeof parsed.apiToken === 'string' && parsed.apiToken.trim() ? parsed.apiToken : '[EN ATTENTE]',
        merchantId: typeof parsed.merchantId === 'string' && parsed.merchantId.trim() ? parsed.merchantId : '[EN ATTENTE]',
        updatedAt: parsed.updatedAt || new Date().toISOString(),
      };
    }
  } catch {
    // fallback
  }
  return DEFAULT_PAWAPAY_CONFIG;
}

export function savePawaPayConfig(partial: Partial<PawaPayConfigState>): PawaPayConfigState {
  const cur = getPawaPayConfig();
  const next: PawaPayConfigState = {
    ...cur,
    ...partial,
    updatedAt: new Date().toISOString(),
  };
  localStorage.setItem(LS_PAWAPAY_CFG, JSON.stringify(next));
  emitSubscriptionUpdate();
  return next;
}

export function isPawaPayOperational(cfg?: PawaPayConfigState): boolean {
  const active = cfg || getPawaPayConfig();
  if (active.mode !== 'PAWAPAY_AUTO') return false;
  const tok = (active.apiToken || '').trim();
  const mid = (active.merchantId || '').trim();
  if (!tok || tok === '[EN ATTENTE]' || tok.length < 8) return false;
  if (!mid || mid === '[EN ATTENTE]' || mid.length < 3) return false;
  return true;
}

export function normalizePhoneKey(raw?: string): string {
  return String(raw || '').replace(/[^\d]/g, '').slice(-9);
}

export function formatExactSubDateTime(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-CD', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function computeExactRemaining(expiresAt?: string, nowMs = Date.now()): {
  expired: boolean;
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  label: string;
} {
  if (!expiresAt) {
    return { expired: true, totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, label: 'Expiré' };
  }
  const endMs = Date.parse(expiresAt);
  if (!Number.isFinite(endMs) || nowMs >= endMs) {
    return { expired: true, totalMs: 0, days: 0, hours: 0, minutes: 0, seconds: 0, label: 'Expiré (Bloqué automatiquement)' };
  }
  const diff = endMs - nowMs;
  const days = Math.floor(diff / 86400000);
  const hours = Math.floor((diff % 86400000) / 3600000);
  const minutes = Math.floor((diff % 3600000) / 60000);
  const seconds = Math.floor((diff % 60000) / 1000);
  const parts: string[] = [];
  if (days > 0) parts.push(`${days}j`);
  parts.push(`${String(hours).padStart(2, '0')}h`);
  parts.push(`${String(minutes).padStart(2, '0')}m`);
  parts.push(`${String(seconds).padStart(2, '0')}s`);
  return {
    expired: false,
    totalMs: diff,
    days,
    hours,
    minutes,
    seconds,
    label: parts.join(' '),
  };
}

export function getAllUserSubscriptions(): UserSubscriptionRecord[] {
  try {
    const raw = localStorage.getItem(LS_USER_SUBS);
    if (raw) {
      const list = JSON.parse(raw) as UserSubscriptionRecord[];
      if (Array.isArray(list)) {
        const now = Date.now();
        let changed = false;
        const normalized = list.map((sub) => {
          const endMs = Date.parse(sub.expiresAt);
          if (sub.status === 'ACTIF' && Number.isFinite(endMs) && now >= endMs) {
            changed = true;
            return { ...sub, status: 'EXPIRÉ' as const };
          }
          return sub;
        });
        if (changed) {
          localStorage.setItem(LS_USER_SUBS, JSON.stringify(normalized));
        }
        return normalized;
      }
    }
  } catch {
    // fallback
  }
  return [];
}

export function getUserSubscriptionForUser(user?: Pick<UserAccount, 'id' | 'phone'> | null): UserSubscriptionRecord | null {
  const list = getAllUserSubscriptions();
  if (list.length === 0) return null;
  if (!user) return null;
  const userPhoneKey = normalizePhoneKey(user.phone);
  const matches = list.filter((s) => {
    if (s.userId && s.userId === user.id) return true;
    const subPhoneKey = normalizePhoneKey(s.userPhone);
    return Boolean(userPhoneKey && subPhoneKey && userPhoneKey === subPhoneKey);
  });
  if (matches.length === 0) return null;
  return matches.sort((a, b) => Date.parse(b.activatedAt) - Date.parse(a.activatedAt))[0];
}

export function getManualSubscriptionRequests(): ManualSubscriptionRequest[] {
  try {
    const raw = localStorage.getItem(LS_MANUAL_REQUESTS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

export function saveManualSubscriptionRequests(list: ManualSubscriptionRequest[]): void {
  localStorage.setItem(LS_MANUAL_REQUESTS, JSON.stringify(list));
  emitSubscriptionUpdate();
}

export function getAdminSubNotifications(): AdminSubNotification[] {
  try {
    const raw = localStorage.getItem(LS_ADMIN_NOTIFS);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

export function markAllAdminSubNotificationsRead(): void {
  const updated = getAdminSubNotifications().map((n) => ({ ...n, read: true }));
  localStorage.setItem(LS_ADMIN_NOTIFS, JSON.stringify(updated));
  emitSubscriptionUpdate();
}

export function getSubscriptionInvoices(): SubscriptionInvoice[] {
  try {
    const raw = localStorage.getItem(LS_INVOICES);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // fallback
  }
  return [];
}

export function getUserSubscriptionInvoices(user?: Pick<UserAccount, 'id' | 'phone'> | null): SubscriptionInvoice[] {
  const all = getSubscriptionInvoices();
  if (!user) return [];
  const pKey = normalizePhoneKey(user.phone);
  return all
    .filter((inv) => {
      if (inv.userId && inv.userId === user.id) return true;
      const iKey = normalizePhoneKey(inv.userPhone);
      return Boolean(pKey && iKey && pKey === iKey);
    })
    .sort((a, b) => Date.parse(b.issuedAt) - Date.parse(a.issuedAt));
}

export function submitManualSubscriptionRequest(params: {
  userId: string;
  userName: string;
  userPhone: string;
  accountCategory: AccountCategory;
  planId: SubscriptionPlanId;
  operator: PaymentOperator;
  smsReference: string;
  screenshotUrl?: string;
  amountCdf?: number;
}): { request: ManualSubscriptionRequest; notification: AdminSubNotification } {
  const plan = getPlanDef(params.planId);
  const amountCdf = params.amountCdf ?? getFourPlanPrice(params.accountCategory, params.planId);
  const nowIso = new Date().toISOString();
  const reqId = `sub-req-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const request: ManualSubscriptionRequest = {
    id: reqId,
    userId: params.userId,
    userName: params.userName.trim() || 'Membre NAYO PRO',
    userPhone: params.userPhone.trim(),
    accountCategory: params.accountCategory,
    planId: params.planId,
    planLabel: plan.label,
    amountCdf,
    operator: params.operator,
    smsReference: params.smsReference.trim().toUpperCase(),
    screenshotUrl: params.screenshotUrl,
    status: 'EN ATTENTE DE VÉRIFICATION',
    submittedAt: nowIso,
  };

  const requests = getManualSubscriptionRequests();
  saveManualSubscriptionRequests([request, ...requests]);

  const notification: AdminSubNotification = {
    id: `sub-notif-${Date.now()}`,
    requestId: reqId,
    title: 'Nouveau paiement abonnement manuel',
    message: `${request.userName} (${request.userPhone}) a envoyé la référence ${request.smsReference} (${request.operator}) pour ${plan.shortLabel} (${amountCdf.toLocaleString('fr-FR')} CDF).`,
    userName: request.userName,
    userPhone: request.userPhone,
    planLabel: plan.label,
    amountCdf,
    operator: request.operator,
    smsReference: request.smsReference,
    createdAt: nowIso,
    read: false,
  };
  const notifs = getAdminSubNotifications();
  localStorage.setItem(LS_ADMIN_NOTIFS, JSON.stringify([notification, ...notifs.slice(0, 49)]));
  emitSubscriptionUpdate();

  return { request, notification };
}

export function activateSubscriptionExact(params: {
  userId: string;
  userName: string;
  userPhone: string;
  accountCategory: AccountCategory;
  planId: SubscriptionPlanId;
  amountCdf: number;
  operator: PaymentOperator;
  transactionRef: string;
  paymentMode: 'PAWAPAY_AUTO' | 'MANUEL_REFERENCE';
  requestId?: string;
}): { subscription: UserSubscriptionRecord; invoice: SubscriptionInvoice } {
  const plan = getPlanDef(params.planId);
  const nowMs = Date.now();
  const activatedAt = new Date(nowMs).toISOString();
  const expiresAt = new Date(nowMs + plan.durationMs).toISOString();

  const invoiceId = `inv-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
  const invoiceNumber = `FAC-NP-${new Date(nowMs).getFullYear()}-${String(Math.floor(10000 + Math.random() * 89999))}`;

  const invoice: SubscriptionInvoice = {
    id: invoiceId,
    invoiceNumber,
    userId: params.userId,
    userName: params.userName,
    userPhone: params.userPhone,
    accountCategory: params.accountCategory,
    planId: params.planId,
    planLabel: plan.label,
    amountCdf: params.amountCdf,
    activatedAt,
    expiresAt,
    operator: params.operator,
    transactionRef: params.transactionRef,
    paymentMode: params.paymentMode,
    issuedAt: activatedAt,
  };

  const invoices = getSubscriptionInvoices();
  localStorage.setItem(LS_INVOICES, JSON.stringify([invoice, ...invoices]));

  const subscription: UserSubscriptionRecord = {
    id: `usub-${nowMs}`,
    userId: params.userId,
    userName: params.userName,
    userPhone: params.userPhone,
    accountCategory: params.accountCategory,
    planId: params.planId,
    planLabel: plan.label,
    amountCdf: params.amountCdf,
    activatedAt,
    expiresAt,
    status: 'ACTIF',
    paymentMode: params.paymentMode,
    operator: params.operator,
    transactionRef: params.transactionRef,
    invoiceId,
  };

  const existing = getAllUserSubscriptions().filter(
    (s) => s.userId !== params.userId && normalizePhoneKey(s.userPhone) !== normalizePhoneKey(params.userPhone)
  );
  localStorage.setItem(LS_USER_SUBS, JSON.stringify([subscription, ...existing]));

  if (params.requestId) {
    const updatedReqs = getManualSubscriptionRequests().map((r) =>
      r.id === params.requestId
        ? {
            ...r,
            status: 'ACTIF' as const,
            activatedAt,
            expiresAt,
            invoiceId,
          }
        : r
    );
    localStorage.setItem(LS_MANUAL_REQUESTS, JSON.stringify(updatedReqs));

    const updatedNotifs = getAdminSubNotifications().map((n) =>
      n.requestId === params.requestId ? { ...n, read: true } : n
    );
    localStorage.setItem(LS_ADMIN_NOTIFS, JSON.stringify(updatedNotifs));
  }

  emitSubscriptionUpdate();
  return { subscription, invoice };
}

export function activateManualSubscriptionRequest(requestId: string): {
  subscription: UserSubscriptionRecord;
  invoice: SubscriptionInvoice;
} | null {
  const req = getManualSubscriptionRequests().find((r) => r.id === requestId);
  if (!req) return null;
  return activateSubscriptionExact({
    userId: req.userId,
    userName: req.userName,
    userPhone: req.userPhone,
    accountCategory: req.accountCategory,
    planId: req.planId,
    amountCdf: req.amountCdf,
    operator: req.operator,
    transactionRef: req.smsReference,
    paymentMode: 'MANUEL_REFERENCE',
    requestId: req.id,
  });
}

export function rejectManualSubscriptionRequest(requestId: string, reason = 'Référence SMS non trouvée'): ManualSubscriptionRequest[] {
  const updated = getManualSubscriptionRequests().map((r) =>
    r.id === requestId ? { ...r, status: 'REJETÉ' as const, rejectionReason: reason } : r
  );
  saveManualSubscriptionRequests(updated);
  return updated;
}

export function formatInvoiceText(inv: SubscriptionInvoice): string {
  return [
    '========================================',
    '        FACTURE OFFICIELLE NAYO PRO     ',
    '========================================',
    `Numéro de facture : ${inv.invoiceNumber}`,
    `Nom               : ${inv.userName}`,
    `Téléphone         : ${inv.userPhone}`,
    `Type d'abonnement : ${inv.planLabel} (${inv.accountCategory})`,
    `Montant           : ${inv.amountCdf.toLocaleString('fr-FR')} CDF`,
    `Opérateur         : ${inv.operator}`,
    `Référence SMS/ID  : ${inv.transactionRef}`,
    `Mode              : ${inv.paymentMode === 'PAWAPAY_AUTO' ? 'PawaPay Automatique (N°1)' : 'Paiement Manuel Référence (Secours)'}`,
    `Date d'activation : ${formatExactSubDateTime(inv.activatedAt)}`,
    `Date d'expiration : ${formatExactSubDateTime(inv.expiresAt)}`,
    `Support NAYO PRO  : ${BRAND_INFO.phoneDisplay}`,
    '========================================',
  ].join('\n');
}

export function downloadInvoiceAsPng(inv: SubscriptionInvoice): void {
  if (typeof document === 'undefined') return;
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1040;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background
  ctx.fillStyle = '#F8FAFC';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Header Banner
  ctx.fillStyle = '#071A3E';
  ctx.fillRect(0, 0, canvas.width, 190);

  ctx.fillStyle = '#FFC107';
  ctx.font = '900 42px sans-serif';
  ctx.fillText('NAYO PRO', 56, 78);

  ctx.fillStyle = '#00C2A8';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('FACTURE OFFICIELLE D’ABONNEMENT', 56, 122);

  ctx.fillStyle = '#E2E8F0';
  ctx.font = '600 18px monospace';
  ctx.fillText(`N° ${inv.invoiceNumber}`, 56, 160);

  // Badge PAYÉ / ACTIF
  ctx.fillStyle = '#10B981';
  ctx.beginPath();
  ctx.roundRect(650, 56, 194, 56, 14);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '900 22px sans-serif';
  ctx.fillText('PAYÉ · ACTIF', 678, 92);

  // White Card
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.roundRect(46, 224, 808, 680, 24);
  ctx.fill();
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 2;
  ctx.stroke();

  const rows: Array<[string, string]> = [
    ['Nom du Titulaire', inv.userName],
    ['Téléphone', inv.userPhone],
    ['Type d’abonnement', `${inv.planLabel} (${inv.accountCategory})`],
    ['Montant Payé', `${inv.amountCdf.toLocaleString('fr-FR')} CDF`],
    ['Opérateur Mobile Money', inv.operator],
    ['Référence SMS / ID', inv.transactionRef],
    ['Mode de Paiement', inv.paymentMode === 'PAWAPAY_AUTO' ? 'PawaPay Automatique (N°1)' : 'Manuel par Référence (Secours)'],
    ['Activé le', formatExactSubDateTime(inv.activatedAt)],
    ['Expire le', formatExactSubDateTime(inv.expiresAt)],
  ];

  let y = 290;
  for (const [label, value] of rows) {
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(label, 84, y);

    ctx.fillStyle = label === 'Montant Payé' ? '#047857' : '#071A3E';
    ctx.font = label === 'Montant Payé' ? '900 26px monospace' : 'bold 21px sans-serif';
    ctx.fillText(value, 84, y + 32);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(84, y + 48);
    ctx.lineTo(816, y + 48);
    ctx.stroke();
    y += 70;
  }

  // Footer
  ctx.fillStyle = '#071A3E';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText(`NAYO PRO RDC · Support : ${BRAND_INFO.phoneDisplay} · www.nayopro.pro`, 84, 965);

  ctx.fillStyle = '#475569';
  ctx.font = '15px sans-serif';
  ctx.fillText('Document officiel généré automatiquement par NAYO PRO. Conservez cette facture.', 84, 996);

  const link = document.createElement('a');
  link.download = `Facture-${inv.invoiceNumber}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
