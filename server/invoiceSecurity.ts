import crypto from 'node:crypto';
import QRCode from 'qrcode';
import type { ExchangeRates, InvoiceCategory, InvoiceHistoryEntry, InvoiceRecord } from '../src/types.ts';

const EPHEMERAL_INVOICE_SECRET = crypto.randomBytes(32).toString('hex');
let warnedMissingInvoiceSecret = false;

export function getInvoiceSigningSecret(): string {
  const dedicated = process.env.INVOICE_SIGNING_SECRET?.trim();
  if (dedicated) return dedicated;
  const sessionFallback = process.env.SESSION_SECRET?.trim();
  if (!warnedMissingInvoiceSecret && process.env.NODE_ENV === 'production') {
    warnedMissingInvoiceSecret = true;
    console.warn(
      '[INVOICE_SECURITY] INVOICE_SIGNING_SECRET est absent en production : sans cette variable fixe, les signatures HMAC des factures ne survivent pas à un redémarrage.'
    );
  }
  return sessionFallback || EPHEMERAL_INVOICE_SECRET;
}

export interface InvoiceThemeMeta {
  category: InvoiceCategory;
  title: string;
  badge: string;
  primaryColor: string;
  accentColor: string;
  providerLabel: string;
}

export const INVOICE_THEMES: Record<InvoiceCategory, InvoiceThemeMeta> = {
  EXPERT: {
    category: 'EXPERT',
    title: 'Facture Prestation Expert',
    badge: 'EXPERT',
    primaryColor: '#0A2A5E',
    accentColor: '#00C2A8',
    providerLabel: 'Expert / Prestataire',
  },
  VENDEUR: {
    category: 'VENDEUR',
    title: 'Facture Vente Marchand',
    badge: 'VENDEUR',
    primaryColor: '#0F766E',
    accentColor: '#F59E0B',
    providerLabel: 'Vendeur / Boutique',
  },
  FOURNISSEUR: {
    category: 'FOURNISSEUR',
    title: 'Facture Fourniture & Matériaux',
    badge: 'FOURNISSEUR',
    primaryColor: '#92400E',
    accentColor: '#FBBF24',
    providerLabel: 'Fournisseur',
  },
  ENTREPRISE: {
    category: 'ENTREPRISE',
    title: 'Facture Entreprise Officielle',
    badge: 'ENTREPRISE',
    primaryColor: '#3730A3',
    accentColor: '#2DD4BF',
    providerLabel: 'Entreprise',
  },
};

export function resolveInvoiceCategory(raw?: string): InvoiceCategory {
  const up = (raw || '').toUpperCase();
  if (up === 'VENDEUR') return 'VENDEUR';
  if (up === 'FOURNISSEUR') return 'FOURNISSEUR';
  if (up === 'ENTREPRISE') return 'ENTREPRISE';
  return 'EXPERT';
}

export function buildCanonicalInvoiceString(inv: Partial<InvoiceRecord>): string {
  return [
    inv.invoiceNumber || '',
    inv.invoiceCategory || 'EXPERT',
    inv.providerId || '',
    inv.clientId || '',
    String(Math.round(Number(inv.amountCdf) || 0)),
    String(inv.originalAmount ?? inv.amountCdf ?? 0),
    inv.originalCurrency || inv.currency || 'CDF',
    inv.paymentStatus || 'EN_ATTENTE',
    inv.status || 'VALIDE',
    inv.createdAt || '',
  ].join('|');
}

export function computeInvoiceSignature(inv: Partial<InvoiceRecord>): string {
  const payload = buildCanonicalInvoiceString(inv);
  return crypto
    .createHmac('sha256', getInvoiceSigningSecret())
    .update(payload)
    .digest('hex');
}

export function verifyInvoiceSignature(inv: Partial<InvoiceRecord>, suppliedSig?: string): boolean {
  const expected = computeInvoiceSignature(inv);
  const candidate = (suppliedSig ?? inv.signatureHmac ?? '').trim().toLowerCase();
  if (!candidate || candidate.length !== expected.length || !/^[a-f0-9]+$/.test(candidate)) {
    return false;
  }
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(candidate, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function generateVerificationCode(): string {
  return `VER-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function sealInvoiceRecord(
  invoice: InvoiceRecord,
  exchangeRates: Partial<ExchangeRates> | undefined,
  opts: {
    category?: InvoiceCategory;
    actorName: string;
    actorRole: string;
    originalAmount?: number;
    originalCurrency?: string;
    paymentConfirmed?: boolean;
    paymentRef?: string;
  }
): InvoiceRecord {
  const category = opts.category || resolveInvoiceCategory(invoice.invoiceCategory);
  const hasAdminRate = Boolean(exchangeRates?.updatedAt) || exchangeRates?.rateSource === 'admin';
  invoice.invoiceCategory = category;
  invoice.status = invoice.status || 'VALIDE';
  invoice.paymentStatus = opts.paymentConfirmed && opts.paymentRef
    ? 'PAYEE_CONFIRMEE'
    : 'EN_ATTENTE';
  if (invoice.paymentStatus === 'PAYEE_CONFIRMEE') {
    invoice.paymentConfirmedAt = new Date().toISOString();
    invoice.paymentConfirmedBy = opts.actorName;
    invoice.paymentRef = opts.paymentRef;
  }
  invoice.originalAmount = Number(opts.originalAmount ?? invoice.amountCdf);
  invoice.originalCurrency = (opts.originalCurrency || invoice.currency || 'CDF').toUpperCase();
  invoice.exchangeRateSnapshot = {
    usdToCdf: Number(exchangeRates?.usdToCdf) > 0 ? Number(exchangeRates!.usdToCdf) : 2300,
    eurToCdf: Number(exchangeRates?.eurToCdf) > 0 ? Number(exchangeRates!.eurToCdf) : 2650,
    source: hasAdminRate ? 'admin' : 'indicatif',
    updatedAt: exchangeRates?.updatedAt,
  };
  invoice.verificationCode = invoice.verificationCode || generateVerificationCode();
  invoice.signatureHmac = computeInvoiceSignature(invoice);
  const entry: InvoiceHistoryEntry = {
    id: `ih-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
    action: 'EMISE',
    note: `Facture officielle ${invoice.invoiceNumber} émise (${invoice.originalAmount} ${invoice.originalCurrency}) — statut paiement : ${invoice.paymentStatus}.`,
    actorName: opts.actorName,
    actorRole: opts.actorRole,
    nextAmountCdf: invoice.amountCdf,
    createdAt: invoice.createdAt,
  };
  invoice.history = Array.isArray(invoice.history) ? [entry, ...invoice.history] : [entry];
  return invoice;
}

export async function generateInvoiceQrDataUrl(verificationUrl: string): Promise<string> {
  return QRCode.toDataURL(verificationUrl, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#071A3E',
      light: '#FFFFFF',
    },
  });
}

export function getPublicAppBaseUrl(reqHost?: string, proto?: string): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const safeProto = proto === 'http' ? 'http' : 'https';
  if (reqHost && /^[a-zA-Z0-9.\-:]+$/.test(reqHost)) {
    return `${safeProto}://${reqHost}`;
  }
  return 'https://www.nayopro.pro';
}
