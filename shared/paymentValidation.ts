export const OFFICIAL_RECEIVING_PHONE_DIGITS_FALLBACK = [
  '243821338794', // Vodacom M-Pesa (GADI EZRA)
  '243853596856', // Orange Money (Jérémie D.)
] as const;

export const OFFICIAL_RECEIVING_PHONE_ERROR =
  "Ceci est le numéro qui reçoit l'argent, entrez VOTRE numéro Mobile Money.";

export interface PaymentNumberLike {
  phone?: string | null;
  enabled?: boolean;
}

export interface PayerIdentityValidationResult {
  ok: boolean;
  nameError?: string;
  phoneError?: string;
  message?: string;
  normalizedPhone?: string;
  cleanName?: string;
}

/**
 * Normalizes a phone number to pure digits, converting local DRC numbers
 * (e.g. 0853596856 or 853596856) to canonical 243XXXXXXXXX when applicable.
 */
export function normalizeMobileMoneyDigits(raw?: string | null): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) {
    return normalizeMobileMoneyDigits(digits.slice(2));
  }
  if (digits.startsWith('2430') && digits.length >= 13) {
    return `243${digits.slice(4)}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `243${digits.slice(1)}`;
  }
  if ((digits.startsWith('8') || digits.startsWith('9')) && digits.length === 9) {
    return `243${digits}`;
  }
  return digits;
}

/**
 * Detects NAYOpro member IDs / matricules such as "NAYO-CL-0022" or "NAYO_EX_0025".
 */
export function isMatriculePattern(value?: string | null): boolean {
  const trimmed = String(value || '').trim();
  if (!trimmed) return false;
  return /^NAYO[\s\-_]*[A-Z]{1,4}[\s\-_]*\d{2,}$/i.test(trimmed);
}

/**
 * Collects canonical digit strings for all official NAYOpro receiving numbers.
 */
export function collectOfficialReceivingDigits(
  paymentNumbers?: PaymentNumberLike[] | null
): string[] {
  const set = new Set<string>(OFFICIAL_RECEIVING_PHONE_DIGITS_FALLBACK);
  if (Array.isArray(paymentNumbers)) {
    for (const entry of paymentNumbers) {
      if (!entry?.phone) continue;
      const norm = normalizeMobileMoneyDigits(entry.phone);
      if (norm.length >= 9) set.add(norm);
    }
  }
  return Array.from(set);
}

/**
 * Returns true if the given phone number matches any official NAYOpro receiving number.
 */
export function isOfficialReceivingNumber(
  phone?: string | null,
  paymentNumbers?: PaymentNumberLike[] | null
): boolean {
  const norm = normalizeMobileMoneyDigits(phone);
  if (norm.length < 9) return false;
  const last9 = norm.slice(-9);
  const officialList = collectOfficialReceivingDigits(paymentNumbers);
  return officialList.some((off) => off === norm || (off.length >= 9 && off.slice(-9) === last9));
}

/**
 * Sanitizes a user/provider display name before pre-filling a payer "Nom complet" input.
 * Never allows a matricule (e.g. NAYO-CL-0022) or generic placeholder.
 */
export function sanitizePayerNameForPrefill(rawName?: string | null): string {
  const trimmed = String(rawName || '').trim();
  if (trimmed.length < 2) return '';
  if (isMatriculePattern(trimmed)) return '';
  const lower = trimmed.toLowerCase();
  if (
    lower === 'client' ||
    lower === 'client nayopro' ||
    lower === 'utilisateur' ||
    lower === 'anonyme' ||
    lower === 'n/a'
  ) {
    return '';
  }
  return trimmed;
}

/**
 * Sanitizes a user/provider phone before pre-filling a payer Mobile Money input.
 * Never pre-fills any official NAYOpro receiving number.
 */
export function sanitizePayerPhoneForPrefill(
  rawPhone?: string | null,
  paymentNumbers?: PaymentNumberLike[] | null
): string {
  const trimmed = String(rawPhone || '').trim();
  if (!trimmed) return '';
  const norm = normalizeMobileMoneyDigits(trimmed);
  if (norm.length < 8) return '';
  if (/^2430{6,}$/.test(norm) || /^0+$/.test(norm)) return '';
  if (isOfficialReceivingNumber(trimmed, paymentNumbers)) return '';
  return trimmed;
}

/**
 * Validates that a payer phone is a plausible Mobile Money number (DRC or international).
 */
export function isValidMobileMoneyPhone(rawPhone?: string | null): boolean {
  const norm = normalizeMobileMoneyDigits(rawPhone);
  if (!norm) return false;
  if (norm.startsWith('243')) {
    return /^243[89]\d{8}$/.test(norm);
  }
  return norm.length >= 9 && norm.length <= 15;
}

/**
 * Validates payer name and Mobile Money phone before payment confirmation or PIN prompt.
 */
export function validatePayerIdentity(params: {
  fullName?: string | null;
  phone?: string | null;
  paymentNumbers?: PaymentNumberLike[] | null;
  requireName?: boolean;
}): PayerIdentityValidationResult {
  const requireName = params.requireName !== false;
  const cleanName = String(params.fullName || '').trim();
  const cleanPhone = String(params.phone || '').trim();
  const normDigits = normalizeMobileMoneyDigits(cleanPhone);

  if (requireName) {
    if (cleanName.length < 2) {
      const msg = 'Veuillez entrer votre vrai Nom complet (prénom et nom).';
      return { ok: false, nameError: msg, message: msg };
    }
    if (isMatriculePattern(cleanName)) {
      const msg =
        'Veuillez entrer votre vrai Nom complet, pas votre matricule (ex. Jean Kabamba).';
      return { ok: false, nameError: msg, message: msg };
    }
    if (!/[A-Za-zÀ-ÖØ-öø-ÿ]{2,}/.test(cleanName)) {
      const msg = 'Veuillez entrer un vrai Nom complet valide.';
      return { ok: false, nameError: msg, message: msg };
    }
  }

  if (!cleanPhone || normDigits.length < 9) {
    const msg =
      'Veuillez entrer VOTRE numéro Mobile Money valide (ex. +243 81 234 56 78).';
    return { ok: false, phoneError: msg, message: msg };
  }

  if (isOfficialReceivingNumber(cleanPhone, params.paymentNumbers)) {
    return {
      ok: false,
      phoneError: OFFICIAL_RECEIVING_PHONE_ERROR,
      message: OFFICIAL_RECEIVING_PHONE_ERROR,
    };
  }

  if (!isValidMobileMoneyPhone(cleanPhone)) {
    const msg =
      'Numéro Mobile Money invalide. En RDC, entrez un numéro Vodacom (81/82/83), Orange (84/85/89) ou Airtel (97/98/99) à 9 chiffres après +243.';
    return { ok: false, phoneError: msg, message: msg };
  }

  return {
    ok: true,
    cleanName,
    normalizedPhone: `+${normDigits}`,
  };
}

export type PaymentRefCollectionName =
  | 'payments'
  | 'paiementsRecus'
  | 'blockedAttempts'
  | 'billboardAds'
  | 'cielOuvertOrders'
  | 'cielOuvertTables';

export interface PaymentRefMatch {
  collection: PaymentRefCollectionName;
  recordId: string;
  normalizedRef: string;
  rawRef: string;
  status?: string;
  ownerName?: string;
  amountCdf?: number;
  operator?: string;
  createdAt?: string;
}

export interface PaymentRefDbLike {
  payments?: Array<{
    id?: string;
    transactionRef?: string | null;
    referenceTransaction?: string | null;
    status?: string;
    providerName?: string;
    nomExpert?: string;
    amountCdf?: number;
    paidAmountCdf?: number;
    operator?: string;
    createdAt?: string;
  }>;
  paiementsRecus?: Array<{
    id?: string;
    transactionRef?: string | null;
    referenceTransaction?: string | null;
    reference?: string | null;
    senderName?: string;
    nomExpert?: string;
    amountCdf?: number;
    montant?: number;
    operator?: string;
    createdAt?: string;
    receivedAtIso?: string;
  }>;
  blockedAttempts?: Array<{
    id?: string;
    transactionRef?: string | null;
    userName?: string;
    paidAmountCdf?: number;
    operator?: string;
    detail?: string;
    createdAt?: string;
  }>;
  billboardAds?: Array<{
    id?: string;
    transactionRef?: string | null;
    status?: string;
    sponsorName?: string;
    title?: string;
    amountCdf?: number;
    operator?: string;
    createdAt?: string;
  }>;
  cielOuvertOrders?: Array<{
    id?: string;
    transactionRef?: string | null;
    paymentStatus?: string;
    buyerName?: string;
    totalAmountCdf?: number;
    operator?: string;
    createdAt?: string;
  }>;
  cielOuvertTables?: Array<{
    id?: string;
    transactionRef?: string | null;
    status?: string;
    paymentStatus?: string;
    sellerName?: string;
    pricePaidCdf?: number;
    operator?: string;
    assignedAt?: string;
  }>;
}

/**
 * Normalizes a payment reference for cross-collection uniqueness checks.
 */
export function normalizePaymentRefKey(raw?: string | null): string {
  return String(raw || '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .toUpperCase()
    .replace(/[\s\-_.]+/g, '');
}

/**
 * Placeholder / exempt internal references that do not represent external Mobile Money refs.
 */
export function isExemptInternalRef(raw?: string | null): boolean {
  const upper = String(raw || '').trim().toUpperCase();
  if (!upper) return true;
  return (
    upper.startsWith('BOSS-FREE-') ||
    upper.startsWith('FOUNDER') ||
    upper === 'EXTERNE-DIRECT' ||
    upper === 'ONLINE-FIRESTORE' ||
    upper === 'BANNERS-FIRESTORE' ||
    upper === 'TEST-'
  );
}

/**
 * Searches all payment-bearing collections for an already-used reference.
 */
export function findPaymentRefAcrossCollections(
  db: PaymentRefDbLike | null | undefined,
  rawRef: string | null | undefined,
  options?: { excludeCollection?: PaymentRefCollectionName; excludeId?: string }
): PaymentRefMatch | null {
  if (!db) return null;
  const rawTrimmed = String(rawRef || '').trim();
  if (!rawTrimmed || isExemptInternalRef(rawTrimmed)) return null;
  const norm = normalizePaymentRefKey(rawTrimmed);
  if (norm.length < 4) return null;

  const isExcluded = (col: PaymentRefCollectionName, id?: string) =>
    Boolean(options?.excludeCollection === col && options?.excludeId && id === options.excludeId);

  for (const p of db.payments || []) {
    if (!p || isExcluded('payments', p.id)) continue;
    const candidate = p.referenceTransaction || p.transactionRef || '';
    if (normalizePaymentRefKey(candidate) === norm) {
      return {
        collection: 'payments',
        recordId: String(p.id || ''),
        normalizedRef: norm,
        rawRef: candidate,
        status: p.status,
        ownerName: p.nomExpert || p.providerName,
        amountCdf: Number(p.paidAmountCdf ?? p.amountCdf ?? 0),
        operator: p.operator,
        createdAt: p.createdAt,
      };
    }
  }

  for (const pr of db.paiementsRecus || []) {
    if (!pr || isExcluded('paiementsRecus', pr.id)) continue;
    const candidate = pr.referenceTransaction || pr.transactionRef || pr.reference || '';
    if (normalizePaymentRefKey(candidate) === norm) {
      return {
        collection: 'paiementsRecus',
        recordId: String(pr.id || ''),
        normalizedRef: norm,
        rawRef: candidate,
        status: 'Reçu',
        ownerName: pr.senderName || pr.nomExpert,
        amountCdf: Number(pr.amountCdf ?? pr.montant ?? 0),
        operator: pr.operator,
        createdAt: pr.receivedAtIso || pr.createdAt,
      };
    }
  }

  for (const b of db.blockedAttempts || []) {
    if (!b || isExcluded('blockedAttempts', b.id)) continue;
    const candidate = b.transactionRef || '';
    if (normalizePaymentRefKey(candidate) === norm) {
      return {
        collection: 'blockedAttempts',
        recordId: String(b.id || ''),
        normalizedRef: norm,
        rawRef: candidate,
        status: 'BLOQUÉE',
        ownerName: b.userName,
        amountCdf: Number(b.paidAmountCdf ?? 0),
        operator: b.operator,
        createdAt: b.createdAt,
      };
    }
  }

  for (const ad of db.billboardAds || []) {
    if (!ad || isExcluded('billboardAds', ad.id)) continue;
    const candidate = ad.transactionRef || '';
    if (!candidate || isExemptInternalRef(candidate)) continue;
    if (normalizePaymentRefKey(candidate) === norm) {
      return {
        collection: 'billboardAds',
        recordId: String(ad.id || ''),
        normalizedRef: norm,
        rawRef: candidate,
        status: ad.status,
        ownerName: ad.sponsorName || ad.title,
        amountCdf: Number(ad.amountCdf ?? 0),
        operator: ad.operator,
        createdAt: ad.createdAt,
      };
    }
  }

  for (const ord of db.cielOuvertOrders || []) {
    if (!ord || isExcluded('cielOuvertOrders', ord.id)) continue;
    const candidate = ord.transactionRef || '';
    if (!candidate || candidate.startsWith('TEST-')) continue;
    if (normalizePaymentRefKey(candidate) === norm) {
      return {
        collection: 'cielOuvertOrders',
        recordId: String(ord.id || ''),
        normalizedRef: norm,
        rawRef: candidate,
        status: ord.paymentStatus,
        ownerName: ord.buyerName,
        amountCdf: Number(ord.totalAmountCdf ?? 0),
        operator: ord.operator,
        createdAt: ord.createdAt,
      };
    }
  }

  for (const tbl of db.cielOuvertTables || []) {
    if (!tbl || isExcluded('cielOuvertTables', tbl.id)) continue;
    const candidate = tbl.transactionRef || '';
    if (!candidate || isExemptInternalRef(candidate)) continue;
    if (normalizePaymentRefKey(candidate) === norm) {
      return {
        collection: 'cielOuvertTables',
        recordId: String(tbl.id || ''),
        normalizedRef: norm,
        rawRef: candidate,
        status: tbl.paymentStatus || tbl.status,
        ownerName: tbl.sellerName,
        amountCdf: Number(tbl.pricePaidCdf ?? 0),
        operator: tbl.operator,
        createdAt: tbl.assignedAt,
      };
    }
  }

  return null;
}

/**
 * Single-process in-memory lock to serialize concurrent checks for the same payment reference.
 * LIMITATION: On multi-instance serverless deployments (e.g. Vercel), this mutex only guards
 * a single runtime instance. Global cross-instance uniqueness requires Firestore transactions.
 */
const inFlightPaymentRefs = new Set<string>();

export function acquirePaymentRefLock(rawRef: string | null | undefined): string | null {
  const norm = normalizePaymentRefKey(rawRef);
  if (!norm || norm.length < 4) return null;
  if (inFlightPaymentRefs.has(norm)) return null;
  inFlightPaymentRefs.add(norm);
  return norm;
}

export function releasePaymentRefLock(normRef: string | null | undefined): void {
  if (!normRef) return;
  inFlightPaymentRefs.delete(normRef);
}

