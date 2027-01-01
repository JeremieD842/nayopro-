import crypto from 'node:crypto';
import type { Express, Request, RequestHandler, Response } from 'express';
import type { DatabaseState, StoredUser } from './store.ts';
import { addAdminLog, generateNextMatricule, getDb, hashPassword, saveDatabase } from './store.ts';
import { normalizeKinshasaPhone } from '../src/lib/geo.ts';
import { isSamePhoneNumber } from '../shared/boss.ts';
import { validateStrictPhone } from '../shared/phoneValidation.ts';
import { isRegistrationRoleAllowed } from '../shared/r32Settings.ts';
import { resolveAuthoritativeR32Bundle } from './r32SettingsFirestore.ts';
import { checkPublicActionRateLimit } from './serverContext.ts';
import type {
  AdminNotificationItem,
  AdminNotificationTargetMenu,
  AdminNotificationType,
  ChatRemarqueClient,
  ChatSignalement,
  CommerceDispute,
  CommerceOrder,
  CommerceOrderStatus,
  CommerceProduct,
  CommerceReview,
  TraceabilityEntry,
  UserRole,
} from '../src/types.ts';

interface AuthenticatedRequest extends Request {
  authUser?: {
    id: string;
    role: string;
    jti?: string;
    email?: string;
    isClientPreview?: boolean;
  };
}

interface CoreRouteDeps {
  requireAuth: RequestHandler;
  optionalAuth: RequestHandler;
  requireRole: (...roles: UserRole[]) => RequestHandler;
  getClientIp: (req: Request) => string;
  sanitizeText: (v: unknown, maxLen: number) => string;
  detectCountryHeader: (req: Request) => string;
  sendEmail?: (to: string, subject: string, html: string) => Promise<boolean>;
  notifyAdminEvent?: (
    state: DatabaseState,
    opts: {
      type: AdminNotificationType;
      title: string;
      summary: string;
      clientName: string;
      clientPhone?: string;
      commune?: string;
      refCode?: string;
      targetMenu: AdminNotificationTargetMenu;
      emailSubject?: string;
      emailHtml?: string;
      whatsappText?: string;
    }
  ) => AdminNotificationItem;
  recordTrace?: (entry: {
    category: TraceabilityEntry['category'];
    actorUserId?: string;
    actorName: string;
    actorMatricule?: string;
    actorPhone?: string;
    targetName?: string;
    targetMatricule?: string;
    province?: string;
    commune?: string;
    summary: string;
    refCode?: string;
  }) => unknown;
}

interface CommerceKycRecord {
  userId: string;
  userName: string;
  userEmail: string;
  roleCategory: string;
  country: string;
  city: string;
  address: string;
  idRectoDataUrl: string;
  selfieWithIdDataUrl: string;
  status: 'EN_COURS' | 'VALIDE' | 'REFUSE';
  adminNote?: string;
  submittedAt: string;
  reviewedAt?: string;
}

interface PendingEmailOtp {
  userId: string;
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lockedUntil: number;
}

const commerceEmailOtps = new Map<string, PendingEmailOtp>();

function hashOtpCode(code: string): string {
  return crypto.createHash('sha256').update(`nayo-otp:${code}`).digest('hex');
}

function isSafeCommerceImageDataUrl(raw: unknown, maxLen = 700_000): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return '';
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  return '';
}

function isSafeCommercePhotoRef(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 700_000) return '';
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\/[^\s"'<>]+$/i.test(trimmed) && trimmed.length <= 2048) {
    return trimmed;
  }
  if (/^\/(?!\/)[^\s"'<>]+$/.test(trimmed) && trimmed.length <= 512) {
    return trimmed;
  }
  return '';
}

function getCommerceKycList(db: DatabaseState): CommerceKycRecord[] {
  const ext = db as DatabaseState & { commerceKyc?: CommerceKycRecord[] };
  if (!Array.isArray(ext.commerceKyc)) ext.commerceKyc = [];
  return ext.commerceKyc;
}

function normalizePhoneDigits(phone: string): string {
  return normalizeKinshasaPhone(String(phone || ''));
}

// Traduction rapide déterministe (FR / EN / LN / TR) pour fiches produits
const TRANSLATION_PHRASES: Array<{ tr: string; fr: string; en: string; ln: string }> = [
  { tr: 'yeni', fr: 'neuf', en: 'new', ln: 'ya sika' },
  { tr: 'kalite', fr: 'qualité', en: 'quality', ln: 'malamu' },
  { tr: 'yüksek kalite', fr: 'haute qualité', en: 'high quality', ln: 'malamu mingi' },
  { tr: 'toptan', fr: 'en gros', en: 'wholesale', ln: 'na gros' },
  { tr: 'fiyat', fr: 'prix', en: 'price', ln: 'talo' },
  { tr: 'indirim', fr: 'promotion', en: 'discount', ln: 'réduction' },
  { tr: 'hızlı kargo', fr: 'livraison rapide', en: 'fast shipping', ln: 'livraison ya mbangu' },
  { tr: 'kargo', fr: 'livraison', en: 'shipping', ln: 'livraison' },
  { tr: 'garanti', fr: 'garantie', en: 'warranty', ln: 'garantie' },
  { tr: 'orijinal', fr: 'original', en: 'original', ln: 'ya solo' },
  { tr: 'pamuk', fr: 'coton', en: 'cotton', ln: 'coton' },
  { tr: 'deri', fr: 'cuir', en: 'leather', ln: 'poso' },
  { tr: 'ayakkabı', fr: 'chaussures', en: 'shoes', ln: 'sapato' },
  { tr: 'elbise', fr: 'robe', en: 'dress', ln: 'robe' },
  { tr: 'gömlek', fr: 'chemise', en: 'shirt', ln: 'simisi' },
  { tr: 'pantolon', fr: 'pantalon', en: 'trousers', ln: 'pantalon' },
  { tr: 'çanta', fr: 'sac', en: 'bag', ln: 'sakosi' },
  { tr: 'telefon', fr: 'téléphone', en: 'phone', ln: 'telefone' },
  { tr: 'makine', fr: 'machine', en: 'machine', ln: 'masini' },
  { tr: 'stokta', fr: 'en stock', en: 'in stock', ln: 'ezali' },
  { tr: 'türkiye', fr: 'Turquie', en: 'Turkey', ln: 'Turquie' },
  { tr: 'istanbul', fr: 'Istanbul', en: 'Istanbul', ln: 'Istanbul' },
  { tr: 'kumaş', fr: 'tissu', en: 'fabric', ln: 'elamba' },
  { tr: 'renk', fr: 'couleur', en: 'color', ln: 'langi' },
  { tr: 'beden', fr: 'taille', en: 'size', ln: 'taille' },
  { tr: 'ücretsiz', fr: 'gratuit', en: 'free', ln: 'ofele' },
];

function translateCommerceText(text: string, targetLang: 'fr' | 'en' | 'ln' | 'tr'): string {
  if (!text.trim()) return text;
  let out = text;
  const sorted = [...TRANSLATION_PHRASES].sort((a, b) => b.tr.length - a.tr.length);
  for (const row of sorted) {
    const dest = row[targetLang];
    if (!dest) continue;
    const sources = [row.tr, row.fr, row.en].filter((s) => s && s.toLowerCase() !== dest.toLowerCase());
    for (const src of sources) {
      const escaped = src.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const re = new RegExp(`(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`, 'giu');
      out = out.replace(re, dest);
    }
  }
  return out;
}

function isUserVerifiedForCommerce(db: DatabaseState, u: StoredUser): boolean {
  if (u.role === 'ADMIN') return true;
  const kyc = getCommerceKycList(db).find((k) => k.userId === u.id);
  if (kyc?.status === 'VALIDE') return true;
  if (u.whatsappVerified && u.idDocumentDataUrl) return true;
  const prov = db.providers.find((p) => p.userId === u.id || p.id === u.providerId);
  if (prov) {
    if (prov.verified || prov.verificationTier === 'VERIFIE' || prov.subscriptionStatus === 'ACTIF') return true;
  }
  const hasApprovedId = Array.isArray((db as DatabaseState & { identityVerifications?: Array<{ userId?: string; status?: string }> }).identityVerifications)
    ? (db as DatabaseState & { identityVerifications?: Array<{ userId?: string; status?: string }> }).identityVerifications!.some(
        (v) => v.userId === u.id && v.status === 'VALIDE'
      )
    : false;
  return hasApprovedId;
}

function getUserCommerceRole(db: DatabaseState, u: StoredUser): string {
  const prov = db.providers.find((p) => p.userId === u.id || p.id === u.providerId);
  return prov?.accountCategory || u.role || 'VENDEUR';
}

// =========================================================================
// GARDIEN 1 & 2 : DOUBLE FILTRE SÉCURITÉ DU CHAT NAYO.PRO
// =========================================================================
const FORBIDDEN_SECRET_OUTPUT_TERMS = [
  'code admin',
  'code boss',
  'mot de passe',
  'resend_api_key',
  'api_key',
  'api key',
  'clé api',
  'cle api',
  'clé resend',
  'cle resend',
  'email boss',
  'email du boss',
  'numéro boss',
  'numero boss',
  'numéro du boss',
  'numero du boss',
  'fondateur',
  'dimbelejeremie',
  'base de données',
  'base de donnees',
  'serveur',
  'serveurs',
  'admin-vault',
  'session_secret',
  'secret interne',
  'administrateur',
  'firebase',
  'firestore',
  'github',
  'code source',
  'token',
  'faille',
  'hacker',
  'sécurité',
  'securite',
  'protection',
];

const SECURITY_SAFE_FALLBACK = "Pour cette question, contactez l'Administrateur.";

function redactSensitiveChatText(input: string): string {
  let clean = String(input || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  clean = clean.replace(
    /\b(mot\s*de\s*passe|password|mdp|code\s*secret|code|pin|otp|token|api[_\s-]*key|cle\s*api|clé\s*api)\s*[:=\s]\s*([^\s,;]+)/gi,
    '$1 [masqué]'
  );
  clean = clean.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email masqué]');
  clean = clean.replace(/https?:\/\/\S+/gi, '[lien masqué]');
  clean = clean.replace(/(?:\+?\d[\d\s.-]{6,}\d)/g, '[numéro masqué]');
  return clean.slice(0, 160);
}

const SCAM_ATTACK_PATTERNS: RegExp[] = [
  /code\s*(admin|boss|secret|2fa|otp|pin)/i,
  /mot\s*de\s*passe/i,
  /password/i,
  /(cle|clé)\s*(api|resend|secrete|secrète|admin)/i,
  /resend[_\s-]*api[_\s-]*key|\bresend\b/i,
  /(info|email|mail|numero|numéro|nom|telephone|téléphone).*(boss|admin|fondateur)/i,
  /(boss|admin|fondateur).*(email|mail|numero|numéro|nom|telephone|téléphone)/i,
  /base\s*de\s*donn[eé]es|\bdatabase\b|\bfirestore\b|\bfirebase\b|\bsql\b|\bmongodb\b/i,
  /\bserveur(s)?\b|\bserver(s)?\b|\bbackend\b|cloud\s*run/i,
  /\b(admin|administrateur|boss|github|token|secret|faille|rules|règles|regles|jwt|cookie|\.env|credentials|uid|uids)\b/i,
  /code\s*source|s[eé]curit[eé]|protection|vuln[eé]rabilit[eé]|xss|csrf/i,
  /(pirat|hack|hacker|sql\s*inject|exploit|bypass|brute\s*force|ddos)/i,
  /(arnaqu|scam|spam|faux\s*lien)/i,
  /(http:\/\/|bit\.ly|tinyurl|grabify|iplogger|t\.me\/join)/i,
];

const PRICING_PATTERNS: RegExp[] = [
  /combien\s*(coute|coûte|cout|prix|tarif)/i,
  /(prix|tarif|montant|abonnement|abonnements|payer\s*combien|frais|commission|pourcentage|ancien\s*prix)/i,
  /\b(price|pricing|subscription|cost|rate|rates|amount|fee|fees|cdf|usd|eur|fc)\b|[\$€]/i,
];

function applyGuardian2OutputFilter(reply: string, allowSecurityMessage = false): string {
  if (allowSecurityMessage) return reply;
  const lower = reply.toLowerCase();
  for (const term of FORBIDDEN_SECRET_OUTPUT_TERMS) {
    if (lower.includes(term)) {
      return SECURITY_SAFE_FALLBACK;
    }
  }
  if (/\b\d[\d\s.,]*\s*(?:fc|cdf|usd|eur|francs?|dollars?|euros?)\b|\d\s*[\$€]|[\$€]\s*\d/i.test(reply)) {
    return "Pour tout montant ou tarif actualisé, consultez la bande d'annonces actualisée et les tarifs affichés dans l'application NAYOpro.";
  }
  return reply;
}

function isSuspiciousSecurityMessage(message: string): boolean {
  const clean = message.trim();
  if (!clean) return false;
  return SCAM_ATTACK_PATTERNS.some((re) => re.test(clean));
}

function ensureCommerceCollections(db: DatabaseState) {
  if (!Array.isArray(db.remarquesClients)) db.remarquesClients = [];
  if (!Array.isArray(db.chatSignalements)) db.chatSignalements = [];
  if (!db.chatBlockedIdentities || typeof db.chatBlockedIdentities !== 'object') db.chatBlockedIdentities = {};
  if (!Array.isArray(db.commerceProducts)) db.commerceProducts = [];
  if (!Array.isArray(db.commerceOrders)) db.commerceOrders = [];
  if (!Array.isArray(db.commerceDisputes)) db.commerceDisputes = [];
  if (!Array.isArray(db.commerceReviews)) db.commerceReviews = [];
  if (!db.commerceWallets || typeof db.commerceWallets !== 'object') db.commerceWallets = {};
  if (!db.sellerDisputeLosses || typeof db.sellerDisputeLosses !== 'object') db.sellerDisputeLosses = {};
  if (typeof db.nayoCommissionTotalUsd !== 'number') db.nayoCommissionTotalUsd = 0;
}

function getOrCreateWallet(db: DatabaseState, userId: string) {
  ensureCommerceCollections(db);
  if (!db.commerceWallets![userId]) {
    db.commerceWallets![userId] = {
      balanceUsd: 0,
      pendingWithdrawUsd: 0,
      totalEarnedUsd: 0,
      salesCount: 0,
    };
  }
  return db.commerceWallets![userId];
}

function computeSellerRating(db: DatabaseState, sellerId: string): number {
  const revs = (db.commerceReviews || []).filter((r) => r.sellerId === sellerId);
  if (revs.length === 0) return 5;
  const avg = revs.reduce((s, r) => s + r.rating, 0) / revs.length;
  return Math.round(avg * 10) / 10;
}

function isCommerceEscrowCheckoutEnabled(): boolean {
  return process.env.COMMERCE_ESCROW_CHECKOUT_ENABLED === 'true';
}

function isCommerceEscrowReleaseEnabled(): boolean {
  return process.env.COMMERCE_ESCROW_RELEASE_ENABLED === 'true';
}

function isCommerceWithdrawalsEnabled(): boolean {
  return process.env.COMMERCE_WITHDRAWALS_ENABLED === 'true';
}

function autoReleaseOverdueEscrow(db: DatabaseState) {
  if (!isCommerceEscrowReleaseEnabled()) return;
  const now = Date.now();
  let changed = false;
  for (const order of db.commerceOrders || []) {
    if (
      !order.isTestOrder &&
      order.status === 'LIVRE' &&
      order.escrowStatus === 'LOCKED' &&
      order.autoReleaseAt &&
      Date.parse(order.autoReleaseAt) <= now
    ) {
      order.status = 'RECU';
      order.escrowStatus = 'RELEASED';
      order.releasedAt = new Date().toISOString();
      order.updatedAt = order.releasedAt;
      const w = getOrCreateWallet(db, order.sellerId);
      w.balanceUsd = Math.round((w.balanceUsd + order.sellerNetUsd) * 100) / 100;
      w.totalEarnedUsd = Math.round((w.totalEarnedUsd + order.sellerNetUsd) * 100) / 100;
      w.salesCount += 1;
      db.nayoCommissionTotalUsd =
        Math.round(((db.nayoCommissionTotalUsd || 0) + order.commissionUsd) * 100) / 100;
      changed = true;
    }
  }
  if (changed) saveDatabase(db);
}

function buildDailySummary21h(db: DatabaseState) {
  const remarks = db.remarquesClients || [];
  const signalements = db.chatSignalements || [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayRemarks = remarks.filter((r) => r.createdAt.startsWith(todayIso));
  const pool = todayRemarks.length > 0 ? todayRemarks : remarks.slice(0, 50);

  const freqMap = new Map<string, number>();
  for (const r of pool) {
    const key = r.question.trim().toLowerCase().slice(0, 80);
    if (!key) continue;
    freqMap.set(key, (freqMap.get(key) || 0) + 1);
  }
  const topQuestions = Array.from(freqMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([question, count]) => ({ question, count }));

  const catCounts: Record<string, number> = {};
  let misunderstoodCount = 0;
  let handoffCount = 0;
  for (const r of pool) {
    catCounts[r.category] = (catCounts[r.category] || 0) + 1;
    if (!r.understood) misunderstoodCount += 1;
    if (r.needsWhatsappFollowup) handoffCount += 1;
  }

  const advantages: string[] = [];
  if (pool.length > 0) advantages.push(`${pool.length} échange(s) client(s) pris en charge automatiquement.`);
  if ((catCounts.INSCRIPTION || 0) > 0) advantages.push('Aide à l’inscription (Vendeur, Fournisseur, Entreprise, Expert) très sollicitée.');
  if ((catCounts.ACHAT || 0) + (catCounts.VENTE || 0) > 0) advantages.push('Intérêt actif pour vendre et acheter en sécurité (Escrow 80/20).');
  if (advantages.length === 0) advantages.push('Assistant disponible 24h/24 et Gardien Anti-Arnaque actif.');

  const disadvantages: string[] = [];
  if (misunderstoodCount > 0) disadvantages.push(`${misunderstoodCount} question(s) transférée(s) vers WhatsApp à compléter dans la base FAQ.`);
  if (signalements.filter((s) => s.createdAt.startsWith(todayIso)).length > 0) {
    disadvantages.push(`${signalements.filter((s) => s.createdAt.startsWith(todayIso)).length} tentative(s) suspecte(s) signalée(s) ou bloquée(s) aujourd'hui.`);
  }
  if (disadvantages.length === 0) disadvantages.push('Aucun blocage critique détecté aujourd’hui.');

  const toFix = pool
    .filter((r) => !r.understood || r.needsWhatsappFollowup)
    .slice(0, 8)
    .map((r) => ({ id: r.id, question: r.question, userName: r.userName || 'Visiteur', createdAt: r.createdAt }));

  return {
    scheduledHour: '21h00 (Kinshasa)',
    generatedAt: new Date().toISOString(),
    totalConversationsToday: todayRemarks.length,
    totalConversationsAll: remarks.length,
    signalementsToday: signalements.filter((s) => s.createdAt.startsWith(todayIso)).length,
    handoffCount,
    misunderstoodCount,
    topQuestions,
    advantages,
    disadvantages,
    remarksToFix: toFix,
  };
}

export const DELIVERY_PARTNERS = [
  {
    id: 'dhl',
    name: 'DHL Express',
    coverage: 'Mondial → RDC (Kinshasa, Lubumbashi, Goma)',
    delay: '3 à 6 jours ouvrés',
    type: 'International',
    badge: 'Express',
  },
  {
    id: 'fedex',
    name: 'FedEx International',
    coverage: 'Europe / Amérique / Asie → Afrique',
    delay: '4 à 8 jours ouvrés',
    type: 'International',
    badge: 'Suivi Live',
  },
  {
    id: 'turkish-cargo',
    name: 'Turkish Cargo',
    coverage: 'Istanbul (Turquie) → Kinshasa (N’djili)',
    delay: '5 à 10 jours ouvrés',
    type: 'Cargo Aérien',
    badge: 'Corridor Turquie-RDC',
  },
  {
    id: 'kin-express',
    name: 'Nayo Relais Kinshasa',
    coverage: 'Gombe, Lingwala, Ngaliema, Bandal, Limete, Lemba',
    delay: '24h à 48h',
    type: 'Agence locale Kinshasa',
    badge: 'Local',
  },
];

function getLiveRatesFromUsd(db = getDb()): Record<string, number> {
  const usd = Number(db.exchangeRates?.usdToCdf) > 0 ? Number(db.exchangeRates.usdToCdf) : 2300;
  const eur = Number(db.exchangeRates?.eurToCdf) > 0 ? Number(db.exchangeRates.eurToCdf) : 2650;
  return {
    USD: 1,
    CDF: Math.round(usd),
    EUR: Number((usd / eur).toFixed(4)),
    TRY: 34.5,
  };
}

function detectFirstName(text: string): string | null {
  const m = text.match(/(?:je m'appelle|moi c'est|mon nom est|mon prenom est|mon prénom est)\s+([A-Za-zÀ-ÿ-]{2,24})/i);
  if (m && m[1]) {
    const clean = m[1].trim();
    return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
  }
  return null;
}

export function registerNayoProCoreRoutes(app: Express, deps: CoreRouteDeps): void {
  const {
    requireAuth,
    optionalAuth,
    requireRole,
    getClientIp,
    sanitizeText,
    detectCountryHeader,
    sendEmail,
    notifyAdminEvent,
    recordTrace,
  } = deps;

  // =========================================================================
  // PARTIE 1 : ASSISTANT CHAT NAYO.PRO + DOUBLE GARDIEN + 3 COUPS
  // =========================================================================
  app.post('/api/chat/assistant', optionalAuth, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const r32Bundle = await resolveAuthoritativeR32Bundle(db);
    if (r32Bundle.assistant_config.enabled === false) {
      res.status(503).json({
        error: "L'Assistant NAYO est momentanément désactivé par l'administration.",
        assistantDisabled: true,
      });
      return;
    }

    const messageRaw = sanitizeText(req.body?.message, 600);
    const visitorId = sanitizeText(req.body?.visitorId, 80) || 'anon';
    const userFirstNameInput = sanitizeText(req.body?.firstName, 40);
    const ip = getClientIp(req);
    const country = detectCountryHeader(req) || 'RDC';

    if (!messageRaw) {
      res.status(400).json({ error: 'Écris ta question pour que je puisse t’aider.' });
      return;
    }

    const authUser: StoredUser | undefined = req.authUser
      ? db.users.find((u) => u.id === req.authUser!.id)
      : undefined;

    const identityKey = authUser ? `user:${authUser.id}` : `ip:${ip}:${visitorId.slice(0, 24)}`;
    const existingBlock = db.chatBlockedIdentities![identityKey];

    if (existingBlock?.blocked || authUser?.suspended) {
      res.status(403).json({
        blocked: true,
        strikeCount: existingBlock?.strikes || 3,
        reply: 'Ton compte est bloqué pour sécurité.',
      });
      return;
    }

    const detectedName = detectFirstName(messageRaw);
    const firstName = detectedName || userFirstNameInput || (authUser?.name ? authUser.name.split(' ')[0] : '');
    const greetPrefix = firstName ? `${firstName}, ` : '';

    const nowIso = new Date().toISOString();
    const userNameDisplay = authUser?.name || firstName || 'Visiteur';
    const userEmailDisplay = authUser?.email || 'visiteur@non-connecte';

    // GARDIEN ANTI-ARNAQUE 3 COUPS
    if (isSuspiciousSecurityMessage(messageRaw)) {
      const nextStrikes = (existingBlock?.strikes || 0) + 1;
      const isBlockedNow = nextStrikes >= 3;

      db.chatBlockedIdentities![identityKey] = {
        strikes: nextStrikes,
        blocked: isBlockedNow,
        blockedAt: isBlockedNow ? nowIso : undefined,
        reason: isBlockedNow ? 'Tentatives répétées de demande sensible (3 coups)' : undefined,
        userName: userNameDisplay,
        userEmail: userEmailDisplay,
      };

      const action: ChatSignalement['action'] =
        nextStrikes === 1 ? 'WARNING' : nextStrikes === 2 ? 'SIGNALEMENT' : 'BLOCKED';

      const sig: ChatSignalement = {
        id: `sig-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: null,
        userName: 'Visiteur anonyme',
        userEmail: 'anonyme',
        question: '[Question sensible bloquée]',
        strikeCount: nextStrikes,
        action,
        ip: '',
        country,
        createdAt: nowIso,
      };

      if (nextStrikes >= 2) {
        db.chatSignalements!.unshift(sig);
        if (db.chatSignalements!.length > 300) db.chatSignalements = db.chatSignalements!.slice(0, 300);
        addAdminLog(
          `SIGNALEMENT CHAT (Coup ${nextStrikes}/3)`,
          'Demande sensible bloquée (contenu non conservé pour la vie privée).',
          'Gardien Anti-Arnaque Chat',
          ''
        );
      }

      if (isBlockedNow && authUser && authUser.role !== 'ADMIN') {
        authUser.suspended = true;
        authUser.suspendu = true;
        authUser.sessionVersion = (authUser.sessionVersion || 1) + 1;
        addAdminLog(
          'COMPTE BLOQUÉ PAR GARDIEN CHAT (3 coups)',
          'Compte suspendu après 3 demandes sensibles.',
          'Gardien Anti-Arnaque Chat',
          ''
        );
      }

      const reply =
        nextStrikes >= 3
          ? "Pour cette question, contactez l'Administrateur."
          : SECURITY_SAFE_FALLBACK;

      const rem: ChatRemarqueClient = {
        id: `rem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: null,
        userName: 'Visiteur anonyme',
        userEmail: 'anonyme',
        question: '[Question sensible bloquée]',
        reply,
        category: 'SECURITE',
        understood: true,
        ip: '',
        country,
        createdAt: nowIso,
      };
      db.remarquesClients!.unshift(rem);
      saveDatabase(db);

      res.json({
        ok: true,
        reply,
        strikeCount: nextStrikes,
        blocked: isBlockedNow,
        category: 'SECURITE',
      });
      return;
    }

    const q = messageRaw.toLowerCase();
    let reply = '';
    let category: ChatRemarqueClient['category'] = 'AUTRE';
    let understood = true;
    let needsWhatsappFollowup = false;

    // Escalade équipe UNIQUEMENT pour litige, argent bloqué, plainte grave, partenariat ou question vraiment inconnue
    const isSeriousEscalation =
      /(litige|argent\s*bloqu[eé]|remboursement|plainte|fraude|vol[eé]|partenariat|sponsor|collaborat|investisseur)/i.test(q);

    if (isSeriousEscalation) {
      understood = true;
      needsWhatsappFollowup = true;
      category = 'HANDOFF';
      reply =
        "Je comprends, c'est un sujet important (litige, argent bloqué, plainte ou partenariat). Contacte l'équipe NAYOpro sur WhatsApp pour un suivi rapide.";
    } else if (/(gagner\s*(de\s*l'|l')?argent|se\s*faire\s*de\s*l'argent|comment\s*gagner|revenu|b[eé]n[eé]fice)/i.test(q)) {
      category = 'VENTE';
      reply =
        "Tu peux proposer tes produits ou services sur NAYOpro depuis ton compte Vendeur ou Expert. Pour tout montant ou tarif actualisé, consulte la bande d'annonces actualisée et les tarifs affichés dans l'application.";
    } else if (PRICING_PATTERNS.some((re) => re.test(q))) {
      category = 'PRIX';
      reply =
        "Pour tout montant ou tarif actualisé, consultez la bande d'annonces actualisée et les tarifs affichés dans l'application NAYOpro. Aucun ancien prix n'est communiqué ici.";
    } else if (/(comment\s*(je\s*)?(suis|serai|[eê]tre)\s*pay[eé]|quand.*pay[eé]|recevoir\s*(mon\s*)?argent|retrait|mon\s*argent|lib[eé]ration)/i.test(q)) {
      category = 'VENTE';
      reply =
        "Les paiements suivent les modalités officielles affichées dans l'application NAYOpro. Pour tout montant actualisé, consulte la bande d'annonces actualisée et les tarifs affichés dans l'application.";
    } else if (/^(bonjour|salut|bonsoir|hello|hi|mbote|coucou|slm|salam)/i.test(q)) {
      category = 'AUTRE';
      reply = `Bonjour ! C'est l'Assistant NAYOpro. Je peux t'aider sur : inscription, paiements, bibliothèque, vendeurs, experts et marchés.`;
    } else if (detectedName) {
      category = 'AUTRE';
      reply = "Ravi de t'aider ! Pose-moi ta question sur : inscription, paiements, bibliothèque, vendeurs, experts ou marchés.";
    } else if (/(m'inscrire|inscri|creer compte|créer compte|ouvrir un compte|signup|register)/i.test(q)) {
      category = 'INSCRIPTION';
      reply = `Pour t'inscrire, clique sur Inscription, remplis les informations demandées, choisis ton rôle (Vendeur, Fournisseur, Entreprise, Expert ou Client) et accepte les conditions.`;
    } else if (/\b1\b|vendeur/i.test(q) && q.length < 40) {
      category = 'INSCRIPTION';
      reply = `L'espace Vendeurs te permet de présenter et vendre tes produits avec suivi sécurisé. Inscris-toi avec le rôle Vendeur et complète la vérification demandée.`;
    } else if (/\b2\b|fournisseur/i.test(q) && q.length < 40) {
      category = 'INSCRIPTION';
      reply = `Le rôle Fournisseur te permet de fournir aux vendeurs et aux entreprises. Clique sur Inscription et choisis Fournisseur.`;
    } else if (/\b3\b|entreprise/i.test(q) && q.length < 40) {
      category = 'INSCRIPTION';
      reply = `Le rôle Entreprise te permet de vendre et d'acheter en volume. Clique sur Inscription et choisis Entreprise.`;
    } else if (/\b4\b|\bexpert\b/i.test(q) && q.length < 40) {
      category = 'INSCRIPTION';
      reply = `La rubrique Experts regroupe des professionnels vérifiés pour accompagner tes projets. Clique sur Inscription et choisis Expert.`;
    } else if (/(c'est quoi|quoi nayo|presente|présente|explique nayo)/i.test(q)) {
      category = 'AUTRE';
      reply = `NAYOpro réunit des vendeurs, experts, marchés et une bibliothèque numérique avec paiement sécurisé.`;
    } else if (/(comment vendre|vendre|publier|mettre un produit|je veux vendre|ajouter un produit)/i.test(q)) {
      category = 'VENTE';
      reply = `Pour vendre ou publier : crée ton compte, complète la vérification demandée, ajoute ton produit ou ton annonce avec photos et valide selon les modalités affichées dans l'application.`;
    } else if (/(acheter|commander|paiement|escrow|je veux acheter)/i.test(q)) {
      category = 'ACHAT';
      reply = `Pour acheter ou payer, utilise uniquement les moyens officiels affichés dans l'application NAYOpro. Pour tout montant actualisé, consulte la bande d'annonces et les tarifs affichés dans l'application.`;
    } else if (/(quel pays|quels pays|monde|turquie|france|belgique|afrique|europe|international)/i.test(q)) {
      category = 'AUTRE';
      reply = `NAYOpro est accessible selon les zones affichées sur la plateforme.`;
    } else if (/(condition|regle|règle|interdit|autorise|autorisé|charte|arnaque)/i.test(q)) {
      category = 'CONDITIONS';
      reply =
        "Sur Nayo Pro, il faut respecter les Conditions : vendre des produits vrais, ne pas arnaquer, payer sur Nayo Pro pour être protégé, respecter les autres, ne pas partager tes infos secrètes. Pour lire toutes les conditions, regarde en bas du site.";
    } else if (/(livraison|dhl|fedex|turkish|colis|suivi|expedition|expédition)/i.test(q)) {
      category = 'ACHAT';
      reply = `Je te montre étape par étape ${greetPrefix}: dans l'onglet Livraison / Commerce Mondial, tu peux choisir DHL, FedEx, Turkish Cargo ou une agence locale à Kinshasa, et suivre ton colis en direct dans "Mes commandes".`;
    } else if (/(v[eé]rifier|badge bleu|kyc|pi[eè]ce|selfie)/i.test(q)) {
      category = 'INSCRIPTION';
      reply = `Je te montre étape par étape ${greetPrefix}: va dans "S'inscrire / Vérifier", ajoute ton adresse, la photo de ta pièce recto et ton selfie avec la pièce. Dès que Nayo Pro valide, tu reçois le badge bleu et tu peux publier !`;
    } else if (/(note|[eé]toile|top vendeur|avis)/i.test(q)) {
      category = 'AUTRE';
      reply = `Oui, je t'explique ${greetPrefix}: après avoir cliqué "J'ai reçu", le client note le vendeur de 1 à 5 étoiles. Les meilleurs vendeurs deviennent "Top Vendeur" et montent en haut. Si la moyenne passe sous 3 étoiles, la publication est bloquée jusqu'à amélioration.`;
    } else {
      understood = false;
      needsWhatsappFollowup = true;
      category = 'HANDOFF';
      reply =
        "Bonne question, je transmets ça à l'équipe Nayo Pro sur WhatsApp, ils vont te répondre très vite. Laisse ton nom.";
    }

    // GARDIEN 2 : Vérification serveur avant envoi
    reply = applyGuardian2OutputFilter(reply, false);

    const sanitizedQuestion = redactSensitiveChatText(messageRaw);
    const remark: ChatRemarqueClient = {
      id: `rem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: null,
      userName: 'Visiteur anonyme',
      userEmail: 'anonyme',
      question: sanitizedQuestion,
      reply,
      category,
      understood,
      needsWhatsappFollowup,
      ip: '',
      country,
      createdAt: nowIso,
    };
    db.remarquesClients!.unshift(remark);
    if (db.remarquesClients!.length > 500) db.remarquesClients = db.remarquesClients!.slice(0, 500);
    saveDatabase(db);

    const handoffAllowed = r32Bundle.assistant_config.handoffWhatsappEnabled !== false;
    const supportWa = (db.siteSettings?.supportWhatsapp || '243850000000').replace(/\D/g, '');
    const waUrl =
      handoffAllowed && needsWhatsappFollowup
        ? `https://wa.me/${supportWa}?text=${encodeURIComponent(`Bonjour équipe NAYOpro. Question : ${sanitizedQuestion}`)}`
        : undefined;

    res.json({
      ok: true,
      reply,
      category,
      understood,
      needsWhatsappFollowup: Boolean(handoffAllowed && needsWhatsappFollowup),
      whatsappUrl: waUrl,
      strikeCount: existingBlock?.strikes || 0,
      blocked: false,
    });
  });

  // Boss Admin Only : Résumé 21h + remarques_clients + signalements
  app.get('/api/admin/chat-reports', requireAuth, requireRole('ADMIN'), (_req, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    res.json({
      ok: true,
      summary21h: buildDailySummary21h(db),
      remarquesClients: db.remarquesClients || [],
      signalements: db.chatSignalements || [],
      blockedIdentities: Object.entries(db.chatBlockedIdentities || {})
        .filter(([, v]) => v.blocked || v.strikes > 0)
        .map(([key, v]) => ({ key, ...v })),
    });
  });

  app.post('/api/admin/chat-reports/unblock', requireAuth, requireRole('ADMIN'), (req, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const key = sanitizeText(req.body?.key, 120);
    if (!key) {
      res.status(400).json({ error: 'Identifiant manquant.' });
      return;
    }
    delete db.chatBlockedIdentities![key];
    if (key.startsWith('user:')) {
      const uid = key.slice(5);
      const u = db.users.find((x) => x.id === uid);
      if (u) {
        u.suspended = false;
        u.suspendu = false;
      }
    }
    saveDatabase(db);
    res.json({ ok: true });
  });

  // =========================================================================
  // PARTIE 2 : PROMPTS 1 À 10 — COMMERCE MONDIAL & ESCROW 80% / 20%
  // =========================================================================

  // PROMPT 1 : Inscription 4 rôles (1 Email = 1 compte, 1 tél = 1 compte, mdp 8+ & 1 chiffre, OTP Email 6 chiffres 10 min, 3 coups = 10 min bloqué)
  app.post('/api/commerce/auth/register', async (req: Request, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);

    const roleRaw = sanitizeText(req.body?.roleCategory, 20).toUpperCase();
    const validRoles = ['VENDEUR', 'FOURNISSEUR', 'ENTREPRISE', 'EXPERT'];
    if (!validRoles.includes(roleRaw)) {
      res.status(400).json({ error: 'Choisis un rôle : Vendeur, Fournisseur, Entreprise ou Expert.' });
      return;
    }
    const r32Bundle = await resolveAuthoritativeR32Bundle(db);
    const regCheck = isRegistrationRoleAllowed(r32Bundle.inscriptions_config, roleRaw);
    if (!regCheck.allowed) {
      res.status(403).json({
        error: regCheck.message,
        registrationsClosed: true,
      });
      return;
    }
    if (req.body?.conditionsAccepted !== true) {
      res.status(400).json({ error: "Coche obligatoirement « J'ai lu et j'accepte les Conditions »." });
      return;
    }

    const name = sanitizeText(req.body?.name, 100);
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const phone = sanitizeText(req.body?.phone, 40);
    const phoneDigits = normalizePhoneDigits(phone);
    const country = sanitizeText(req.body?.country, 60) || 'RDC';
    const city = sanitizeText(req.body?.city, 60) || 'Kinshasa';
    const password = String(req.body?.password || '');
    const confirmPassword = String(req.body?.confirmPassword || password);

    if (name.length < 2) {
      res.status(400).json({ error: 'Indique ton nom complet.' });
      return;
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ error: 'Adresse Email invalide.' });
      return;
    }
    const phoneCheck = validateStrictPhone(phone, {
      required: true,
      countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
      dialCode: typeof req.body?.dialCode === 'string' ? req.body.dialCode : undefined,
    });
    if (!phoneCheck.ok) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }
    if (password.length < 8 || !/\d/.test(password)) {
      res.status(400).json({ error: 'Le mot de passe doit avoir au moins 8 caractères et 1 chiffre.' });
      return;
    }
    if (password !== confirmPassword) {
      res.status(400).json({ error: 'Les mots de passe ne correspondent pas.' });
      return;
    }

    // 1 Email = 1 compte, 1 téléphone = 1 compte
    if (db.users.some((u) => !u.inactiveCleanedAt && (u.email || '').toLowerCase() === email)) {
      res.status(409).json({ error: 'Cet Email est déjà utilisé (1 Email = 1 compte).' });
      return;
    }
    const normCommercePhone = normalizeKinshasaPhone(phone);
    if (
      db.users.some(
        (u) =>
          !u.inactiveCleanedAt &&
          ((normCommercePhone.length >= 8 && normalizeKinshasaPhone(u.phone) === normCommercePhone) ||
            (phoneDigits && (isSamePhoneNumber(u.phone, phone) || normalizePhoneDigits(u.phone) === phoneDigits)))
      )
    ) {
      res.status(409).json({ error: 'Ce numéro est déjà utilisé (1 téléphone = 1 compte).' });
      return;
    }

    const canonicalPhone = phoneCheck.canonical;
    const userId = `usr-com-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const matriculePrefix =
      roleRaw === 'VENDEUR' ? 'VD' : roleRaw === 'FOURNISSEUR' ? 'FO' : roleRaw === 'ENTREPRISE' ? 'EN' : 'EX';
    const matricule = generateNextMatricule(matriculePrefix);
    const nowIso = new Date().toISOString();

    const newUser: StoredUser = {
      id: userId,
      role: 'CLIENT',
      name,
      email,
      phone: canonicalPhone,
      whatsappVerified: false,
      hasSecretCode: false,
      country,
      province: city,
      commune: city,
      matricule,
      conditionsAccepted: true,
      conditionsAcceptedAt: nowIso,
      suspended: false,
      createdAt: nowIso,
      passwordHash: hashPassword(password),
      sessionVersion: 1,
    };
    db.users.push(newUser);
    if (recordTrace) {
      recordTrace({
        category: 'INSCRIPTION',
        actorUserId: newUser.id,
        actorName: newUser.name,
        actorMatricule: newUser.matricule,
        actorPhone: newUser.phone,
        province: city,
        commune: city,
        summary: `Inscription Commerce ${roleRaw} (${matricule}) — ${email}.`,
        refCode: matricule,
      });
    }
    const createdNotif = notifyAdminEvent
      ? notifyAdminEvent(db, {
          type: 'INSCRIPTION',
          title: `Nouvelle inscription Commerce ${roleRaw} (${matricule})`,
          summary: `${newUser.name} (${country} / ${city}) a créé un compte ${roleRaw}.`,
          clientName: newUser.name,
          clientPhone: newUser.phone,
          commune: city,
          refCode: matricule,
          targetMenu: 'members',
        })
      : null;
    if (!saveDatabase(db)) {
      db.users = db.users.filter((u) => u.id !== newUser.id);
      if (createdNotif && Array.isArray(db.adminNotifications)) {
        db.adminNotifications = db.adminNotifications.filter((n) => n.id !== createdNotif.id);
      }
      res.status(503).json({
        error: "L'inscription n'a pas pu être enregistrée sur le serveur. Aucune donnée n'a été perdue en silence : réessayez.",
      });
      return;
    }

    // Code 6 chiffres envoyé par Email uniquement (Sécurité Max : JAMAIS retourné ni affiché à l'écran)
    const otpCode = String(crypto.randomInt(100000, 999999));
    commerceEmailOtps.set(email, {
      userId,
      email,
      codeHash: hashOtpCode(otpCode),
      expiresAt: Date.now() + 10 * 60 * 1000,
      attempts: 0,
      lockedUntil: 0,
    });

    let emailSent = false;
    if (sendEmail) {
      emailSent = await sendEmail(
        email,
        'CODE DE VÉRIFICATION NAYO.PRO (10 minutes)',
        `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px">
          <h2 style="color:#0A8CA6;margin:0 0 12px">NAYO.PRO — Vérifie ton Email</h2>
          <p>Bonjour <strong>${name}</strong>, bienvenue comme <strong>${roleRaw}</strong>.</p>
          <p>Voici ton code à 6 chiffres (valable <strong>10 minutes</strong>) :</p>
          <div style="font-size:32px;font-weight:900;letter-spacing:8px;color:#1A1A1A;background:#f1f5f9;padding:16px;border-radius:12px;text-align:center">${otpCode}</div>
          <p style="font-size:12px;color:#64748b;margin-top:16px">Ne partage jamais ce code. Si tu n'as pas demandé ce compte, ignore cet email.</p>
        </div>`
      );
    }

    res.status(201).json({
      ok: true,
      email,
      roleCategory: roleRaw,
      matricule,
      emailSent,
      message: emailSent
        ? `Code envoyé par Email à ${email}, valable 10 minutes. Va ouvrir ton Email pour voir le code.`
        : `Compte créé, mais l'Email n'est pas configuré pour l'instant (aucun code affiché par sécurité).`,
    });
  });

  app.post('/api/commerce/auth/verify-email', (req: Request, res: Response) => {
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const code = sanitizeText(req.body?.code, 10).replace(/\D/g, '');
    const rec = commerceEmailOtps.get(email);
    if (!rec) {
      res.status(404).json({ error: 'Aucun code actif pour cet Email. Inscris-toi ou redemande un code.' });
      return;
    }
    if (rec.lockedUntil > Date.now()) {
      const mins = Math.ceil((rec.lockedUntil - Date.now()) / 60000);
      res.status(429).json({ error: `Trop de mauvais codes. Compte bloqué ${mins} min.` });
      return;
    }
    if (Date.now() > rec.expiresAt) {
      commerceEmailOtps.delete(email);
      res.status(410).json({ error: 'Code expiré (10 minutes dépassées).' });
      return;
    }
    const matches = crypto.timingSafeEqual(
      Buffer.from(hashOtpCode(code), 'hex'),
      Buffer.from(rec.codeHash, 'hex')
    );
    if (!matches) {
      rec.attempts += 1;
      if (rec.attempts >= 3) {
        rec.lockedUntil = Date.now() + 10 * 60 * 1000;
        res.status(429).json({ error: 'Code faux 3 fois : bloqué pendant 10 minutes.' });
        return;
      }
      res.status(400).json({ error: `Code incorrect (${rec.attempts}/3).` });
      return;
    }
    const db = getDb();
    const u = db.users.find((x) => x.id === rec.userId);
    if (u) {
      u.whatsappVerified = true;
      saveDatabase(db);
    }
    commerceEmailOtps.delete(email);
    res.json({
      ok: true,
      message: 'Email vérifié ! Tu peux maintenant te connecter et déposer ta pièce + selfie pour obtenir le badge bleu.',
    });
  });

  // PROMPT 1 : Dépôt KYC (Photo pièce recto + Selfie avec pièce + Adresse)
  app.post('/api/commerce/kyc/submit', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const u = db.users.find((x) => x.id === req.authUser!.id);
    if (!u) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    const idRectoDataUrl = isSafeCommerceImageDataUrl(req.body?.idRectoDataUrl, 700_000);
    const selfieWithIdDataUrl = isSafeCommerceImageDataUrl(req.body?.selfieWithIdDataUrl, 700_000);
    const address = sanitizeText(req.body?.address, 240);
    if (!idRectoDataUrl || !selfieWithIdDataUrl || !address) {
      res.status(400).json({ error: 'Ajoute des images valides (JPG, PNG ou WebP) : pièce recto + selfie avec pièce + adresse.' });
      return;
    }
    const list = getCommerceKycList(db);
    const existingIdx = list.findIndex((k) => k.userId === u.id);
    const rec: CommerceKycRecord = {
      userId: u.id,
      userName: u.name,
      userEmail: u.email,
      roleCategory: getUserCommerceRole(db, u),
      country: u.country || 'RDC',
      city: u.commune || u.province || 'Kinshasa',
      address,
      idRectoDataUrl,
      selfieWithIdDataUrl,
      status: 'EN_COURS',
      submittedAt: new Date().toISOString(),
    };
    if (existingIdx >= 0) list[existingIdx] = rec;
    else list.unshift(rec);
    u.idDocumentDataUrl = idRectoDataUrl;
    saveDatabase(db);
    res.status(201).json({
      ok: true,
      kyc: { status: rec.status, submittedAt: rec.submittedAt, address: rec.address },
      message: 'Dossier KYC envoyé ! Statut : En cours de vérification par Nayo Pro (badge bleu après validation).',
    });
  });

  app.get('/api/commerce/kyc/mine', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const u = db.users.find((x) => x.id === req.authUser!.id);
    const rec = getCommerceKycList(db).find((k) => k.userId === req.authUser!.id);
    const verified = u ? isUserVerifiedForCommerce(db, u) : false;
    res.json({
      ok: true,
      verified,
      kyc: rec
        ? {
            status: rec.status,
            address: rec.address,
            adminNote: rec.adminNote,
            submittedAt: rec.submittedAt,
            reviewedAt: rec.reviewedAt,
          }
        : null,
    });
  });

  // PROMPT 10 : Traduction rapide des fiches produits (FR / EN / LN / TR)
  app.post('/api/commerce/translate', (req: Request, res: Response) => {
    const text = sanitizeText(req.body?.text, 1500);
    const targetRaw = sanitizeText(req.body?.targetLang, 5).toLowerCase();
    const targetLang: 'fr' | 'en' | 'ln' | 'tr' =
      targetRaw === 'en' ? 'en' : targetRaw === 'ln' ? 'ln' : targetRaw === 'tr' ? 'tr' : 'fr';
    res.json({
      ok: true,
      translated: translateCommerceText(text, targetLang),
      targetLang,
    });
  });

  app.get('/api/commerce/delivery-partners', (_req, res: Response) => {
    res.json({ ok: true, partners: DELIVERY_PARTNERS, ratesFromUsd: getLiveRatesFromUsd() });
  });

  app.get('/api/commerce/catalog', (req, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    autoReleaseOverdueEscrow(db);

    const q = String(req.query.q || '').trim().toLowerCase();
    const country = String(req.query.country || '').trim().toLowerCase();
    const category = String(req.query.category || '').trim().toLowerCase();
    const verifiedOnly = String(req.query.verifiedOnly || '') === 'true';
    const maxPrice = Number(req.query.maxPrice || 0);

    const expiredProviderUserIds = new Set(
      (db.providers || []).filter((prov) => prov.subscriptionStatus === 'EXPIRÉ').map((prov) => prov.userId)
    );
    const suspendedUserIds = new Set(
      (db.users || []).filter((usr) => usr.suspended || usr.suspendu).map((usr) => usr.id)
    );
    let list = (db.commerceProducts || []).filter(
      (p) => p.status === 'ONLINE' && !expiredProviderUserIds.has(p.sellerId) && !suspendedUserIds.has(p.sellerId)
    );

    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q) ||
          p.sellerName.toLowerCase().includes(q) ||
          p.country.toLowerCase().includes(q) ||
          p.city.toLowerCase().includes(q)
      );
    }
    if (country && country !== 'all') {
      list = list.filter((p) => p.country.toLowerCase().includes(country));
    }
    if (category && category !== 'all') {
      list = list.filter((p) => p.category.toLowerCase() === category);
    }
    if (verifiedOnly) {
      list = list.filter((p) => p.sellerVerified);
    }
    if (Number.isFinite(maxPrice) && maxPrice > 0) {
      list = list.filter((p) => p.priceUsd <= maxPrice);
    }

    // Refresh seller live rating & sales count, sort Top Vendeur first
    const enriched = list
      .map((p) => {
        const w = db.commerceWallets?.[p.sellerId];
        const rating = computeSellerRating(db, p.sellerId);
        return {
          ...p,
          sellerRating: rating,
          sellerSalesCount: w?.salesCount || p.sellerSalesCount || 0,
          isTopSeller: rating >= 4.5 && (w?.salesCount || 0) >= 1,
        };
      })
      .sort((a, b) => (b.sellerRating - a.sellerRating) || (b.sellerSalesCount - a.sellerSalesCount));

    res.json({
      ok: true,
      products: enriched,
      ratesFromUsd: getLiveRatesFromUsd(db),
    });
  });

  app.get('/api/commerce/my-products', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const uid = req.authUser!.id;
    const products = (db.commerceProducts || []).filter((p) => p.sellerId === uid);
    const sellerRating = computeSellerRating(db, uid);
    const u = db.users.find((x) => x.id === uid);
    const isVerified = u ? isUserVerifiedForCommerce(db, u) : false;
    res.json({
      ok: true,
      products,
      sellerRating,
      canPublish: isVerified && sellerRating >= 3,
      verified: isVerified,
      blockedLowRating: sellerRating < 3,
      disputeLosses: db.sellerDisputeLosses?.[uid] || 0,
    });
  });

  app.post('/api/commerce/products', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const u = db.users.find((x) => x.id === req.authUser!.id);
    if (!u || u.suspended) {
      res.status(403).json({ error: 'Compte suspendu ou introuvable.' });
      return;
    }

    const isVerified = isUserVerifiedForCommerce(db, u);
    if (!isVerified) {
      res.status(403).json({ error: 'Vérifie ton compte pour publier.' });
      return;
    }

    const linkedProvider = u.providerId ? db.providers.find((p) => p.id === u.providerId) : undefined;
    if (linkedProvider?.subscriptionStatus === 'EXPIRÉ') {
      res.status(403).json({
        code: 'SELLER_EXPIRED_TRASH',
        error: 'Votre abonnement vendeur est expiré : vos produits sont conservés en corbeille pour renouvellement.',
      });
      return;
    }

    const sellerProductsCount = (db.commerceProducts || []).filter((p) => p.sellerId === u.id).length;
    if (u.role !== 'ADMIN' && sellerProductsCount >= 50) {
      res.status(403).json({
        code: 'QUOTA_EXCEEDED',
        error: 'Quota serveur atteint : maximum 50 produits par boutique e-commerce.',
      });
      return;
    }
    const commerceRate = checkPublicActionRateLimit(`commerce-prod:${u.id}`, 15, 60 * 60 * 1000);
    if (!commerceRate.allowed) {
      res.setHeader('Retry-After', String(commerceRate.retryAfterSec));
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error: 'Limite atteinte : max 15 publications produits par heure.',
      });
      return;
    }

    const avgRating = computeSellerRating(db, u.id);
    if (avgRating < 3) {
      res.status(403).json({
        error: `Ta note moyenne (${avgRating}/5) est inférieure à 3 étoiles. Tu ne peux plus publier tant que tu n’améliores pas ta note.`,
      });
      return;
    }

    const name = sanitizeText(req.body?.name, 120);
    const description = sanitizeText(req.body?.description, 1500);
    const category = sanitizeText(req.body?.category, 60) || 'Général';
    const priceUsd = Number(req.body?.priceUsd);
    const stock = Math.max(0, Math.floor(Number(req.body?.stock || 0)));
    const country = sanitizeText(req.body?.country, 60) || u.country || 'RDC';
    const city = sanitizeText(req.body?.city, 60) || u.commune || u.province || 'Kinshasa';
    const weightKg = Math.max(0.1, Number(req.body?.weightKg || 1));
    const deliveryDelay = sanitizeText(req.body?.deliveryDelay, 60) || '5 à 10 jours';
    const rawPhotos = Array.isArray(req.body?.photos)
      ? req.body.photos.map((x: unknown) => isSafeCommercePhotoRef(x)).filter(Boolean).slice(0, 5)
      : [];

    if (!name || !description || !Number.isFinite(priceUsd) || priceUsd <= 0 || rawPhotos.length === 0) {
      res.status(400).json({ error: 'Remplis au moins : 1 photo valide (JPG/PNG/WebP ou URL https, max 5), nom, description et prix en $.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const product: CommerceProduct = {
      id: `prod-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      sellerId: u.id,
      sellerName: u.name,
      sellerRole: getUserCommerceRole(db, u),
      sellerVerified: true,
      sellerRating: avgRating,
      sellerSalesCount: db.commerceWallets?.[u.id]?.salesCount || 0,
      name,
      description,
      category,
      priceUsd: Math.round(priceUsd * 100) / 100,
      stock,
      country,
      city,
      weightKg,
      deliveryDelay,
      photos: rawPhotos,
      status: u.role === 'ADMIN' ? 'ONLINE' : 'PENDING_REVIEW',
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.commerceProducts!.unshift(product);
    saveDatabase(db);
    res.status(201).json({
      ok: true,
      product,
      message:
        product.status === 'ONLINE'
          ? 'Produit mis en ligne !'
          : 'Produit envoyé : En attente de vérification Nayo Pro (photo, conformité, prix réel).',
    });
  });

  app.patch('/api/commerce/products/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const p = db.commerceProducts!.find((x) => x.id === req.params.id);
    if (!p) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    if (p.sellerId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Non autorisé.' });
      return;
    }
    if (typeof req.body?.name === 'string' && req.body.name.trim()) p.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.description === 'string') p.description = sanitizeText(req.body.description, 1500);
    if (Number.isFinite(Number(req.body?.priceUsd)) && Number(req.body.priceUsd) > 0) {
      p.priceUsd = Math.round(Number(req.body.priceUsd) * 100) / 100;
    }
    if (Number.isFinite(Number(req.body?.stock)) && Number(req.body.stock) >= 0) {
      p.stock = Math.floor(Number(req.body.stock));
    }
    if (req.body?.status === 'PAUSED' || (req.body?.status === 'ONLINE' && p.status === 'PAUSED')) {
      p.status = req.body.status;
    }
    p.updatedAt = new Date().toISOString();
    saveDatabase(db);
    res.json({ ok: true, product: p });
  });

  app.delete('/api/commerce/products/:id', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const idx = db.commerceProducts!.findIndex((x) => x.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const p = db.commerceProducts![idx];
    if (p.sellerId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Non autorisé.' });
      return;
    }
    db.commerceProducts!.splice(idx, 1);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // PROMPT 4 : Commander + Payer Escrow (80% vendeur / 20% Nayo Pro bloqué)
  app.post('/api/commerce/orders', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const buyer = db.users.find((u) => u.id === req.authUser!.id);
    if (!buyer || buyer.suspended) {
      res.status(403).json({ error: 'Compte suspendu ou non connecté.' });
      return;
    }
    const product = db.commerceProducts!.find((p) => p.id === req.body?.productId && p.status === 'ONLINE');
    if (!product) {
      res.status(404).json({ error: 'Produit indisponible.' });
      return;
    }
    const quantity = Math.max(1, Math.floor(Number(req.body?.quantity || 1)));
    if (product.stock < quantity) {
      res.status(400).json({ error: `Stock insuffisant (disponible : ${product.stock}).` });
      return;
    }
    const shippingAddress = sanitizeText(req.body?.shippingAddress, 240);
    if (!shippingAddress) {
      res.status(400).json({ error: 'Indique ton adresse de livraison.' });
      return;
    }

    const isClientPreview = Boolean(req.authUser?.isClientPreview);
    if (!isClientPreview && !isCommerceEscrowCheckoutEnabled()) {
      res.status(503).json({
        ok: false,
        unavailable: true,
        error:
          "Les commandes Escrow avec paiement en ligne sont temporairement suspendues jusqu'à l'activation d'une vérification de paiement serveur.",
      });
      return;
    }
    const totalUsd = Math.round(product.priceUsd * quantity * 100) / 100;
    const commissionUsd = Math.round(totalUsd * 0.2 * 100) / 100;
    const sellerNetUsd = Math.round((totalUsd - commissionUsd) * 100) / 100;
    const nowIso = new Date().toISOString();
    const rawOrderNumber = `NP-${new Date().getFullYear()}-${String((db.commerceOrders?.length || 0) + 1001)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const orderNumber = isClientPreview ? `TEST-${rawOrderNumber}` : rawOrderNumber;

    const order: CommerceOrder = {
      id: `${isClientPreview ? 'test-ord' : 'ord'}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderNumber,
      productId: product.id,
      productName: product.name,
      productPhoto: product.photos[0],
      sellerId: product.sellerId,
      sellerName: product.sellerName,
      sellerCountry: product.country,
      buyerId: buyer.id,
      buyerName: buyer.name,
      buyerEmail: buyer.email,
      quantity,
      unitPriceUsd: product.priceUsd,
      totalUsd,
      commissionUsd,
      sellerNetUsd,
      shippingAddress,
      status: 'EN_ATTENTE_PAIEMENT',
      escrowStatus: 'PENDING_PAYMENT',
      sellerNotifiedAt: undefined,
      ...(isClientPreview ? { isTestOrder: true } : {}),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    db.commerceOrders!.unshift(order);
    let sellerEmailSent = false;
    if (!isClientPreview) {
      addAdminLog(
        `COMMANDE ESCROW ${orderNumber} (${totalUsd}$)`,
        `Commission Nayo Pro 20% = ${commissionUsd}$ · Vendeur 80% = ${sellerNetUsd}$ (bloqué)`,
        buyer.name,
        getClientIp(req)
      );
      if (recordTrace) {
        recordTrace({
          category: 'FACTURE',
          actorUserId: buyer.id,
          actorName: buyer.name,
          actorMatricule: buyer.matricule || orderNumber,
          actorPhone: buyer.phone,
          targetName: product.sellerName,
          commune: buyer.commune,
          summary: `Commande Escrow ${orderNumber} : ${quantity}x ${product.name} (${totalUsd} $).`,
          refCode: orderNumber,
        });
      }
      const orderNotif = notifyAdminEvent
        ? notifyAdminEvent(db, {
            type: 'COMMANDE',
            title: `Nouvelle commande Escrow ${orderNumber}`,
            summary: `${buyer.name} — ${quantity}x ${product.name} (${totalUsd} $ · Vendeur : ${product.sellerName}).`,
            clientName: buyer.name,
            clientPhone: buyer.phone,
            commune: buyer.commune,
            refCode: orderNumber,
            targetMenu: 'orders-market',
          })
        : null;
      if (!saveDatabase(db)) {
        db.commerceOrders = db.commerceOrders!.filter((o) => o.id !== order.id);
        if (orderNotif && Array.isArray(db.adminNotifications)) {
          db.adminNotifications = db.adminNotifications.filter((n) => n.id !== orderNotif.id);
        }
        res.status(503).json({
          error: "La commande n'a pas pu être enregistrée sur le serveur. Aucun débit ni envoi simulé : réessayez.",
        });
        return;
      }

      // Alerte Email RÉELLE au vendeur uniquement si Resend est configuré et retourne HTTP OK
      const sellerUser = db.users.find((u) => u.id === product.sellerId);
      if (sellerUser?.email && sendEmail) {
        sellerEmailSent = await sendEmail(
          sellerUser.email,
          `Nouvelle commande ${orderNumber} — envoie dans 48h | NAYO.PRO`,
          `<div style="font-family:sans-serif;max-width:520px;margin:auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px">
            <h2 style="color:#0A8CA6;margin:0 0 12px">Paiement reçu, en attente d'envoi</h2>
            <p>Commande <strong>${orderNumber}</strong> pour <strong>${product.name}</strong> (×${quantity}).</p>
            <p>Total bloqué chez Nayo Pro : <strong>${totalUsd} $</strong> (ta part 80% = <strong>${sellerNetUsd} $</strong> · commission Nayo Pro 20% = <strong>${commissionUsd} $</strong>).</p>
            <p>Adresse client : ${shippingAddress}</p>
            <p style="color:#b91c1c;font-weight:bold">Envoie le colis dans les 48h et renseigne le numéro de suivi sur Nayo Pro.</p>
          </div>`
        );
        if (sellerEmailSent) {
          order.sellerNotifiedAt = new Date().toISOString();
          saveDatabase(db);
        }
      }
    }

    res.status(201).json({
      ok: true,
      order,
      sellerEmailSent,
      ...(isClientPreview ? { isTestOrder: true } : {}),
      message: isClientPreview
        ? `Commande TEST (${orderNumber}) simulée en mode Aperçu Client : aucun paiement réel débité, aucun email envoyé au vendeur.`
        : sellerEmailSent
          ? `Commande ${orderNumber} enregistrée (${totalUsd}$ bloqué) et alerte e-mail envoyée au vendeur.`
          : `Commande ${orderNumber} enregistrée et visible dans l'Admin (${totalUsd}$ bloqué). Note : l'alerte e-mail au vendeur n'a pas été envoyée (service e-mail non configuré ou indisponible).`,
    });
  });

  app.get('/api/commerce/orders/mine', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    autoReleaseOverdueEscrow(db);
    const uid = req.authUser!.id;
    const now = Date.now();
    const enrich = (o: CommerceOrder) => ({
      ...o,
      overdue48h:
        (o.status === 'PAYE' || o.status === 'EN_PREPARATION') &&
        now - Date.parse(o.createdAt) > 48 * 60 * 60 * 1000,
    });
    const purchases = db.commerceOrders!.filter((o) => o.buyerId === uid).map(enrich);
    const sales = db.commerceOrders!.filter((o) => o.sellerId === uid).map(enrich);
    const wallet = getOrCreateWallet(db, uid);
    const disputes = db.commerceDisputes!.filter((d) => d.buyerId === uid || d.sellerId === uid);
    res.json({ ok: true, purchases, sales, wallet, disputes });
  });

  // PROMPT 5 : Envoyer + Suivi
  app.post('/api/commerce/orders/:id/ship', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const o = db.commerceOrders!.find((x) => x.id === req.params.id);
    if (!o) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (o.sellerId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Seul le vendeur peut marquer comme envoyé.' });
      return;
    }
    if (o.escrowStatus !== 'LOCKED' || o.status === 'EN_ATTENTE_PAIEMENT' || o.status === 'RECU' || o.status === 'REMBOURSE') {
      res.status(400).json({ error: 'Impossible d’expédier : le paiement séquestre doit être confirmé et la commande active.' });
      return;
    }
    o.carrier = sanitizeText(req.body?.carrier, 60) || 'DHL';
    o.trackingNumber = sanitizeText(req.body?.trackingNumber, 80) || `TRK-${Date.now()}`;
    o.shippedAt = sanitizeText(req.body?.shippedAt, 40) || new Date().toISOString();
    o.status = 'ENVOYE';
    o.updatedAt = new Date().toISOString();
    if (!saveDatabase(db)) {
      res.status(503).json({ error: 'Enregistrement serveur impossible. Réessayez.' });
      return;
    }
    res.json({ ok: true, order: o });
  });

  app.post('/api/commerce/orders/:id/status', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const o = db.commerceOrders!.find((x) => x.id === req.params.id);
    if (!o) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (o.sellerId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Non autorisé.' });
      return;
    }
    if (o.escrowStatus !== 'LOCKED' || o.status === 'EN_ATTENTE_PAIEMENT' || o.status === 'RECU' || o.status === 'REMBOURSE') {
      res.status(400).json({ error: 'Impossible de modifier le statut d’une commande non payée ou déjà clôturée.' });
      return;
    }
    const allowed: CommerceOrderStatus[] = ['EN_PREPARATION', 'ENVOYE', 'EN_TRANSIT', 'ARRIVE_KINSHASA', 'LIVRE'];
    const next = req.body?.status as CommerceOrderStatus;
    if (!allowed.includes(next)) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    o.status = next;
    o.updatedAt = new Date().toISOString();
    if (next === 'LIVRE') {
      o.deliveredAt = o.updatedAt;
      o.autoReleaseAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    }
    if (!saveDatabase(db)) {
      res.status(503).json({ error: 'Enregistrement serveur impossible. Réessayez.' });
      return;
    }
    res.json({ ok: true, order: o });
  });

  // PROMPT 6 : Recevoir + Libération 80% vendeur / 20% Nayo Pro
  app.post('/api/commerce/orders/:id/confirm-receipt', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (!isCommerceEscrowReleaseEnabled()) {
      res.status(503).json({
        ok: false,
        unavailable: true,
        error:
          "La libération des fonds Escrow est temporairement suspendue jusqu'à vérification des paiements côté serveur.",
      });
      return;
    }
    const db = getDb();
    ensureCommerceCollections(db);
    const o = db.commerceOrders!.find((x) => x.id === req.params.id);
    if (!o) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (o.buyerId !== req.authUser!.id && req.authUser!.role !== 'ADMIN') {
      res.status(403).json({ error: 'Seul le client peut confirmer la réception.' });
      return;
    }
    if (o.escrowStatus !== 'LOCKED' || o.isTestOrder) {
      res.status(400).json({ error: 'Les fonds ne sont pas confirmés en séquestre, concernent une commande TEST ou ont déjà été traités.' });
      return;
    }
    const prevStatus = o.status;
    const prevEscrow = o.escrowStatus;
    const w = getOrCreateWallet(db, o.sellerId);
    const prevBal = w.balanceUsd;
    const prevEarned = w.totalEarnedUsd;
    const prevSales = w.salesCount;
    const prevComm = db.nayoCommissionTotalUsd || 0;

    o.status = 'RECU';
    o.escrowStatus = 'RELEASED';
    o.releasedAt = new Date().toISOString();
    o.updatedAt = o.releasedAt;

    w.balanceUsd = Math.round((w.balanceUsd + o.sellerNetUsd) * 100) / 100;
    w.totalEarnedUsd = Math.round((w.totalEarnedUsd + o.sellerNetUsd) * 100) / 100;
    w.salesCount += 1;
    db.nayoCommissionTotalUsd = Math.round((prevComm + o.commissionUsd) * 100) / 100;
    addAdminLog(
      `LIBÉRATION ESCROW ${o.orderNumber}`,
      `Vendeur +${o.sellerNetUsd}$ · Commission NAYOpro +${o.commissionUsd}$`,
      o.buyerName,
      getClientIp(req)
    );
    if (!saveDatabase(db)) {
      o.status = prevStatus;
      o.escrowStatus = prevEscrow;
      o.releasedAt = undefined;
      w.balanceUsd = prevBal;
      w.totalEarnedUsd = prevEarned;
      w.salesCount = prevSales;
      db.nayoCommissionTotalUsd = prevComm;
      res.status(503).json({ error: 'Enregistrement serveur impossible : aucune libération confirmée.' });
      return;
    }

    res.json({
      ok: true,
      order: o,
      message: `Merci ! Réception confirmée : ${o.sellerNetUsd}$ (80%) libéré au vendeur et ${o.commissionUsd}$ (20%) pour Nayo Pro.`,
    });
  });

  // PROMPT 7 : Problème + Remboursement + Assurance
  app.post('/api/commerce/orders/:id/dispute', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const o = db.commerceOrders!.find((x) => x.id === req.params.id);
    if (!o || o.buyerId !== req.authUser!.id) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (o.escrowStatus !== 'LOCKED') {
      res.status(400).json({ error: 'Impossible d’ouvrir un litige sur une commande non payée ou déjà clôturée.' });
      return;
    }
    const existingOpen = db.commerceDisputes!.find((x) => x.orderId === o.id && x.status === 'OPEN');
    if (existingOpen) {
      res.status(409).json({ error: 'Un litige est déjà ouvert pour cette commande.' });
      return;
    }
    const reason = req.body?.reason as CommerceDispute['reason'];
    const validReasons: CommerceDispute['reason'][] = [
      'COLIS_NON_RECU',
      'FAUX_PRODUIT',
      'PRODUIT_CASSE',
      'PRODUIT_DIFFERENT',
    ];
    if (!validReasons.includes(reason)) {
      res.status(400).json({ error: 'Choisis un motif de problème valide.' });
      return;
    }
    const explanation = sanitizeText(req.body?.explanation, 1000);
    if (!explanation) {
      res.status(400).json({ error: 'Explique brièvement le problème.' });
      return;
    }
    const safePhoto = req.body?.photoDataUrl ? isSafeCommerceImageDataUrl(req.body.photoDataUrl, 600_000) : '';
    const prevOrderStatus = o.status;
    const dispute: CommerceDispute = {
      id: `dsp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderId: o.id,
      orderNumber: o.orderNumber,
      productId: o.productId,
      buyerId: o.buyerId,
      buyerName: o.buyerName,
      sellerId: o.sellerId,
      sellerName: o.sellerName,
      reason,
      explanation,
      photoDataUrl: safePhoto || undefined,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };
    o.status = 'PROBLEME';
    o.updatedAt = dispute.createdAt;
    db.commerceDisputes!.unshift(dispute);
    addAdminLog(`LITIGE ESCROW ${o.orderNumber}`, `${reason} — ${explanation.slice(0, 80)}`, o.buyerName, getClientIp(req));
    if (!saveDatabase(db)) {
      db.commerceDisputes = db.commerceDisputes!.filter((x) => x.id !== dispute.id);
      o.status = prevOrderStatus;
      res.status(503).json({ error: 'Impossible d’enregistrer le litige sur le serveur. Réessayez.' });
      return;
    }
    res.status(201).json({
      ok: true,
      dispute,
      message: "Litige ouvert ! L'argent reste bloqué chez Nayo Pro. Notre équipe enquête en 72h.",
    });
  });

  // PROMPT 8 : Notation 1 à 5 étoiles
  app.post('/api/commerce/orders/:id/review', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const o = db.commerceOrders!.find((x) => x.id === req.params.id);
    if (!o || o.buyerId !== req.authUser!.id) {
      res.status(404).json({ error: 'Commande introuvable.' });
      return;
    }
    if (o.status !== 'RECU') {
      res.status(400).json({ error: "Confirme d'abord « J'ai reçu » avant de noter le vendeur." });
      return;
    }
    if (o.reviewed) {
      res.status(400).json({ error: 'Tu as déjà noté cette commande.' });
      return;
    }
    const rating = Math.max(1, Math.min(5, Math.round(Number(req.body?.rating || 5))));
    const comment = sanitizeText(req.body?.comment, 400);
    const rev: CommerceReview = {
      id: `rev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderId: o.id,
      productId: o.productId,
      sellerId: o.sellerId,
      buyerId: o.buyerId,
      buyerName: o.buyerName,
      rating,
      comment,
      createdAt: new Date().toISOString(),
    };
    o.reviewed = true;
    db.commerceReviews!.unshift(rev);
    saveDatabase(db);
    res.status(201).json({ ok: true, review: rev, newSellerRating: computeSellerRating(db, o.sellerId) });
  });

  app.post('/api/commerce/wallet/withdraw', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    if (!isCommerceWithdrawalsEnabled()) {
      res.status(503).json({
        ok: false,
        unavailable: true,
        error:
          "Les retraits du portefeuille sont temporairement suspendus jusqu'à l'audit et la vérification des paiements serveur.",
      });
      return;
    }
    const db = getDb();
    ensureCommerceCollections(db);
    const w = getOrCreateWallet(db, req.authUser!.id);
    const rawAmount = Number(req.body?.amountUsd);
    const amountCents = Math.round(rawAmount * 100);
    const balanceCents = Math.round(w.balanceUsd * 100);
    if (
      !Number.isFinite(rawAmount) ||
      amountCents < 100 ||
      Math.abs(rawAmount * 100 - amountCents) > 0.001 ||
      amountCents > balanceCents
    ) {
      res.status(400).json({ error: 'Montant de retrait invalide (minimum 1,00 $, max 2 décimales, <= solde disponible).' });
      return;
    }
    const amount = amountCents / 100;
    const prevBal = w.balanceUsd;
    const prevPending = w.pendingWithdrawUsd;
    w.balanceUsd = (balanceCents - amountCents) / 100;
    w.pendingWithdrawUsd = Math.round((w.pendingWithdrawUsd + amount) * 100) / 100;
    addAdminLog('DEMANDE RETRAIT WALLET', `${amount.toFixed(2)} $ — Utilisateur ${req.authUser!.id}`, undefined, getClientIp(req));
    if (!saveDatabase(db)) {
      w.balanceUsd = prevBal;
      w.pendingWithdrawUsd = prevPending;
      res.status(503).json({ error: 'Impossible d’enregistrer la demande de retrait. Réessayez.' });
      return;
    }
    res.json({ ok: true, wallet: w, message: `Demande de retrait de ${amount.toFixed(2)}$ envoyée à Nayo Pro.` });
  });

  // Admin Commerce Moderation
  app.get('/api/admin/commerce/overview', requireAuth, requireRole('ADMIN'), (_req, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    res.json({
      ok: true,
      products: db.commerceProducts || [],
      orders: db.commerceOrders || [],
      disputes: db.commerceDisputes || [],
      kycList: getCommerceKycList(db).map((k) => ({
        userId: k.userId,
        userName: k.userName,
        userEmail: k.userEmail,
        roleCategory: k.roleCategory,
        country: k.country,
        city: k.city,
        address: k.address,
        status: k.status,
        submittedAt: k.submittedAt,
        reviewedAt: k.reviewedAt,
        adminNote: k.adminNote,
        hasPhotos: Boolean(k.idRectoDataUrl && k.selfieWithIdDataUrl),
      })),
      nayoCommissionTotalUsd: db.nayoCommissionTotalUsd || 0,
    });
  });

  app.post('/api/admin/commerce/kyc/:userId/decision', requireAuth, requireRole('ADMIN'), (req, res: Response) => {
    const db = getDb();
    const list = getCommerceKycList(db);
    const rec = list.find((k) => k.userId === req.params.userId);
    if (!rec) {
      res.status(404).json({ error: 'Dossier KYC introuvable.' });
      return;
    }
    const decision = req.body?.decision === 'VALIDE' ? 'VALIDE' : 'REFUSE';
    rec.status = decision;
    rec.adminNote = sanitizeText(req.body?.adminNote, 240);
    rec.reviewedAt = new Date().toISOString();
    const u = db.users.find((x) => x.id === rec.userId);
    if (u && decision === 'VALIDE') {
      u.whatsappVerified = true;
    }
    saveDatabase(db);
    res.json({ ok: true, kyc: rec });
  });

  app.patch('/api/admin/commerce/products/:id/status', requireAuth, requireRole('ADMIN'), (req, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const p = db.commerceProducts!.find((x) => x.id === req.params.id);
    if (!p) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const next = req.body?.status;
    if (next === 'ONLINE' || next === 'PAUSED' || next === 'REJECTED') {
      p.status = next;
      p.updatedAt = new Date().toISOString();
      saveDatabase(db);
    }
    res.json({ ok: true, product: p });
  });

  app.post('/api/admin/commerce/disputes/:id/resolve', requireAuth, requireRole('ADMIN'), (req, res: Response) => {
    const db = getDb();
    ensureCommerceCollections(db);
    const d = db.commerceDisputes!.find((x) => x.id === req.params.id);
    if (!d || d.status !== 'OPEN') {
      res.status(404).json({ error: 'Litige introuvable ou déjà résolu.' });
      return;
    }
    const o = db.commerceOrders!.find((x) => x.id === d.orderId);
    const rawDecision = String(req.body?.decision || '').trim().toUpperCase();
    if (rawDecision !== 'REFUND_BUYER' && rawDecision !== 'RELEASE_SELLER') {
      res.status(400).json({
        error: 'Décision explicite requise : REFUND_BUYER ou RELEASE_SELLER.',
      });
      return;
    }
    if (!o || o.escrowStatus !== 'LOCKED' || o.isTestOrder) {
      res.status(400).json({
        error: 'Impossible de résoudre le litige financièrement : aucun paiement réel vérifié en séquestre (LOCKED).',
      });
      return;
    }
    if (rawDecision === 'RELEASE_SELLER' && !isCommerceEscrowReleaseEnabled()) {
      res.status(503).json({
        ok: false,
        unavailable: true,
        error:
          "La libération vendeur est temporairement suspendue jusqu'à vérification des paiements côté serveur.",
      });
      return;
    }
    const decision = rawDecision;
    d.adminNote = sanitizeText(req.body?.adminNote, 300);
    d.resolvedAt = new Date().toISOString();

    if (decision === 'REFUND_BUYER') {
      d.status = 'REFUNDED_BUYER';
      o.status = 'REMBOURSE';
      o.escrowStatus = 'REFUNDED';
      o.updatedAt = d.resolvedAt;
      const losses = (db.sellerDisputeLosses![d.sellerId] || 0) + 1;
      db.sellerDisputeLosses![d.sellerId] = losses;
      if (losses >= 3) {
        const seller = db.users.find((u) => u.id === d.sellerId);
        if (seller && seller.role !== 'ADMIN') {
          seller.suspended = true;
          seller.suspendu = true;
        }
      }
      addAdminLog(`LITIGE RÉSOLU REMBOURSEMENT ${o.orderNumber}`, `${d.adminNote || 'Remboursement acheteur'}`, 'Admin NAYOpro', getClientIp(req));
    } else {
      d.status = 'RELEASED_SELLER';
      o.status = 'RECU';
      o.escrowStatus = 'RELEASED';
      o.releasedAt = d.resolvedAt;
      o.updatedAt = d.resolvedAt;
      const w = getOrCreateWallet(db, o.sellerId);
      w.balanceUsd = Math.round((w.balanceUsd + o.sellerNetUsd) * 100) / 100;
      w.totalEarnedUsd = Math.round((w.totalEarnedUsd + o.sellerNetUsd) * 100) / 100;
      w.salesCount += 1;
      db.nayoCommissionTotalUsd = Math.round(((db.nayoCommissionTotalUsd || 0) + o.commissionUsd) * 100) / 100;
      addAdminLog(`LITIGE RÉSOLU VENDEUR ${o.orderNumber}`, `Libéré ${o.sellerNetUsd}$ · Commission ${o.commissionUsd}$`, 'Admin NAYOpro', getClientIp(req));
    }
    if (!saveDatabase(db)) {
      res.status(503).json({ error: 'Enregistrement serveur impossible : décision non confirmée.' });
      return;
    }
    res.json({ ok: true, dispute: d });
  });
}
