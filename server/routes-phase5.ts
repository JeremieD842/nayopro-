import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { WORLD_CURRENCIES } from '../src/lib/currencyMath.ts';
import type { InvoiceHistoryEntry, InvoiceVerificationStatus } from '../src/types.ts';
import {
  INVOICE_THEMES,
  computeInvoiceSignature,
  generateInvoiceQrDataUrl,
  getPublicAppBaseUrl,
  resolveInvoiceCategory,
  verifyInvoiceSignature,
} from './invoiceSecurity.ts';
import { getDb, recordTraceability, sanitizeUser, saveDatabase } from './store.ts';
import {
  type AuthenticatedRequest,
  checkPublicActionRateLimit,
  detectCountryHeaderSync,
  getClientIp,
  notifyAdminClientEvent,
  optionalAuth,
  requireAuth,
  requireRole,
  sanitizeText,
} from './serverContext.ts';

const COUNTRY_DEFAULT_CURRENCY: Record<string, string> = {
  CD: 'CDF',
  CG: 'XAF',
  CM: 'XAF',
  GA: 'XAF',
  SN: 'XOF',
  CI: 'XOF',
  ML: 'XOF',
  FR: 'EUR',
  BE: 'EUR',
  DE: 'EUR',
  ES: 'EUR',
  IT: 'EUR',
  PT: 'EUR',
  US: 'USD',
  GB: 'GBP',
  CA: 'CAD',
  CH: 'CHF',
  BR: 'BRL',
  AO: 'AOA',
  ZA: 'ZAR',
  KE: 'KES',
  RW: 'RWF',
  UG: 'UGX',
  TZ: 'TZS',
  NG: 'NGN',
  GH: 'GHS',
  MA: 'MAD',
  AE: 'AED',
};

const VALID_CURRENCY_CODES = new Set(WORLD_CURRENCIES.map((c) => c.code.toUpperCase()));

function computeLocaleProposal(countryCodeRaw: string): { countryCode: string; suggestedCurrency: string; supportsLocal: boolean } {
  const code = (countryCodeRaw || 'CD').toUpperCase().slice(0, 2);
  const mapped = COUNTRY_DEFAULT_CURRENCY[code];
  if (mapped && VALID_CURRENCY_CODES.has(mapped)) {
    return { countryCode: code, suggestedCurrency: mapped, supportsLocal: true };
  }
  return { countryCode: code, suggestedCurrency: 'USD', supportsLocal: false };
}

export function registerPhase5Routes(app: Express): void {
  // =========================================================================
  // 1. QR CODE & VÉRIFICATION PUBLIQUE MINIMALE DES FACTURES SIGNÉES
  // =========================================================================
  app.get('/api/invoices/:id/qr', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const invoice = (db.invoices || []).find(
      (inv) => inv.id === req.params.id || inv.invoiceNumber === req.params.id
    );
    if (!user || !invoice) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    const isAllowed =
      user.role === 'ADMIN' ||
      invoice.clientId === user.id ||
      (Boolean(user.providerId) && invoice.providerId === user.providerId);
    if (!isAllowed) {
      res.status(403).json({ error: 'Accès interdit à cette facture.' });
      return;
    }

    // Assurer la signature serveur pour les anciennes factures historiques si absente
    if (!invoice.signatureHmac) {
      invoice.signatureHmac = computeInvoiceSignature(invoice);
      saveDatabase();
    }

    const baseUrl = getPublicAppBaseUrl(req.get('host'), req.protocol);
    const verifyUrl = `${baseUrl}/verifier-facture?ref=${encodeURIComponent(invoice.invoiceNumber)}&sig=${encodeURIComponent(invoice.signatureHmac)}`;
    const qrDataUrl = await generateInvoiceQrDataUrl(verifyUrl);
    const category = resolveInvoiceCategory(invoice.invoiceCategory);

    res.json({
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      verificationCode: invoice.verificationCode || null,
      signatureHmac: invoice.signatureHmac,
      verifyUrl,
      qrDataUrl,
      theme: INVOICE_THEMES[category],
      warning:
        'Le QR seul n’est pas une preuve : vérifiez la correspondance exacte du numéro, de la date, du montant et du statut sur NAYOpro.',
    });
  });

  app.get('/api/public/invoices/verify', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const rate = checkPublicActionRateLimit(`invoice_verify:${ip}`, 30, 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: 'Trop de vérifications en peu de temps. Veuillez patienter une minute.',
      });
      return;
    }

    const ref = sanitizeText(req.query.ref, 60).toUpperCase();
    const code = sanitizeText(req.query.code, 40).toUpperCase();
    const suppliedSig = sanitizeText(req.query.sig, 128).toLowerCase();

    if (!ref && !code) {
      res.status(400).json({ error: 'Veuillez fournir le numéro de facture (NAYO-FAC-...) ou le code de vérification.' });
      return;
    }

    const db = getDb();
    const invoice = (db.invoices || []).find((inv) => {
      if (ref && inv.invoiceNumber.toUpperCase() === ref) return true;
      if (code && inv.verificationCode && inv.verificationCode.toUpperCase() === code) return true;
      return false;
    });

    if (!invoice) {
      const payload = {
        verificationStatus: 'INTROUVABLE' as InvoiceVerificationStatus,
        found: false,
        signatureVerified: false,
        tamperDetected: false,
        message: 'Aucune facture officielle NAYOpro ne correspond à cette référence.',
        notice:
          'Le QR code seul ne constitue pas une preuve. Vérifiez directement la référence officielle sur NAYOpro.',
      };
      res.status(404).json(payload);
      return;
    }

    const signatureVerified = suppliedSig
      ? verifyInvoiceSignature(invoice, suppliedSig)
      : Boolean(invoice.signatureHmac && verifyInvoiceSignature(invoice));

    // Si une signature est fournie et ne correspond PAS -> facture falsifiée / altérée !
    if (suppliedSig && !signatureVerified) {
      res.status(400).json({
        verificationStatus: 'INTROUVABLE' as InvoiceVerificationStatus,
        found: true,
        signatureVerified: false,
        tamperDetected: true,
        invoiceNumber: invoice.invoiceNumber,
        message:
          'Alerte falsification : la signature numérique fournie ne correspond pas à la facture officielle enregistrée sur NAYOpro.',
        notice:
          'Le QR seul n’est pas une preuve. Ne vous fiez pas à une copie modifiée.',
      });
      return;
    }

    const isCancelled = invoice.status === 'ANNULEE' || invoice.paymentStatus === 'ANNULEE';
    const verificationStatus: InvoiceVerificationStatus = isCancelled ? 'ANNULEE' : 'VALIDE';
    const category = resolveInvoiceCategory(invoice.invoiceCategory);
    const theme = INVOICE_THEMES[category];

    // Minimum nécessaire uniquement : zéro téléphone, zéro adresse privée, zéro description détaillée
    res.json({
      verificationStatus,
      found: true,
      signatureVerified,
      tamperDetected: false,
      invoiceNumber: invoice.invoiceNumber,
      invoiceCategory: category,
      badge: theme.badge,
      title: theme.title,
      issuedAt: invoice.createdAt,
      amountCdf: invoice.amountCdf,
      originalAmount: invoice.originalAmount ?? invoice.amountCdf,
      originalCurrency: invoice.originalCurrency || invoice.currency || 'CDF',
      paymentStatus: invoice.paymentStatus || 'EN_ATTENTE',
      issuerName: invoice.providerName,
      issuerMatricule: invoice.providerMatricule,
      clientMatriculeMasked: invoice.clientMatricule
        ? `${invoice.clientMatricule.slice(0, 7)}***`
        : undefined,
      cancelledAt: isCancelled ? invoice.cancelledAt : undefined,
      correctionsCount: Array.isArray(invoice.history)
        ? invoice.history.filter((h) => h.action === 'CORRECTION').length
        : 0,
      message: isCancelled
        ? 'Cette facture existe mais a été ANNULÉE par l’administration NAYOpro.'
        : signatureVerified
          ? 'Facture officielle authentique et signature serveur vérifiée.'
          : 'Facture trouvée dans le registre officiel NAYOpro. Fournissez le lien signé complet pour confirmer l’empreinte.',
      notice:
        'Le QR seul n’est pas une preuve : comparez toujours le numéro, le montant, la date et le statut ci-dessus.',
    });
  });

  // =========================================================================
  // 2. OPÉRATIONS ADMIN SÉCURISÉES SUR FACTURES (PAIEMENT RÉEL, ANNULATION, CORRECTION)
  // =========================================================================
  app.post(
    '/api/admin/invoices/:id/confirm-payment',
    requireAuth,
    requireRole('ADMIN'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = getDb();
      const invoice = (db.invoices || []).find((inv) => inv.id === req.params.id);
      if (!invoice) {
        res.status(404).json({ error: 'Facture introuvable.' });
        return;
      }
      if (invoice.status === 'ANNULEE') {
        res.status(409).json({ error: 'Impossible de marquer payée une facture annulée.' });
        return;
      }
      const paymentRef = sanitizeText(req.body?.paymentRef, 80);
      if (paymentRef.length < 4) {
        res.status(400).json({
          error: 'Une référence de paiement confirmée (min 4 caractères) est obligatoire avant de marquer une facture comme payée.',
        });
        return;
      }

      const prevPaymentStatus = invoice.paymentStatus;
      const prevConfirmedAt = invoice.paymentConfirmedAt;
      const prevConfirmedBy = invoice.paymentConfirmedBy;
      const prevRef = invoice.paymentRef;
      const prevSig = invoice.signatureHmac;
      const prevHistory = Array.isArray(invoice.history) ? [...invoice.history] : [];

      const nowIso = new Date().toISOString();
      const actorName = req.authUser?.email || 'Admin NAYOpro';
      invoice.paymentStatus = 'PAYEE_CONFIRMEE';
      invoice.paymentConfirmedAt = nowIso;
      invoice.paymentConfirmedBy = actorName;
      invoice.paymentRef = paymentRef;
      const entry: InvoiceHistoryEntry = {
        id: `ih-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        action: 'PAIEMENT_CONFIRME',
        note: `Paiement réellement confirmé (réf. ${paymentRef}).`,
        actorName,
        actorRole: 'ADMIN',
        nextAmountCdf: invoice.amountCdf,
        createdAt: nowIso,
      };
      invoice.history = [entry, ...prevHistory];
      invoice.signatureHmac = computeInvoiceSignature(invoice);

      if (!saveDatabase()) {
        invoice.paymentStatus = prevPaymentStatus;
        invoice.paymentConfirmedAt = prevConfirmedAt;
        invoice.paymentConfirmedBy = prevConfirmedBy;
        invoice.paymentRef = prevRef;
        invoice.signatureHmac = prevSig;
        invoice.history = prevHistory;
        res.status(503).json({ error: 'Enregistrement indisponible. Paiement non confirmé.' });
        return;
      }

      notifyAdminClientEvent(db, {
        type: 'PAIEMENT',
        dedupeKey: `inv_paid:${invoice.id}:${paymentRef}`,
        title: `Paiement confirmé ${invoice.invoiceNumber}`,
        summary: `Facture ${invoice.invoiceNumber} confirmée payée (réf. ${paymentRef}).`,
        clientName: invoice.clientName,
        refCode: invoice.invoiceNumber,
        targetMenu: 'quotes',
      });

      recordTraceability({
        category: 'FACTURE',
        actorUserId: req.authUser?.id,
        actorName,
        targetName: invoice.clientName,
        summary: `Paiement confirmé sur facture ${invoice.invoiceNumber} (réf. ${paymentRef}).`,
        refCode: invoice.invoiceNumber,
      });

      res.json({ invoice, message: `Paiement confirmé sur ${invoice.invoiceNumber}.` });
    }
  );

  app.post(
    '/api/admin/invoices/:id/cancel',
    requireAuth,
    requireRole('ADMIN'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = getDb();
      const invoice = (db.invoices || []).find((inv) => inv.id === req.params.id);
      if (!invoice) {
        res.status(404).json({ error: 'Facture introuvable.' });
        return;
      }
      if (invoice.status === 'ANNULEE') {
        res.status(409).json({ error: 'Cette facture est déjà annulée.' });
        return;
      }
      const reason = sanitizeText(req.body?.reason, 300);
      if (reason.length < 5) {
        res.status(400).json({ error: 'Un motif d’annulation (min 5 caractères) est obligatoire.' });
        return;
      }

      const prevStatus = invoice.status;
      const prevPayStatus = invoice.paymentStatus;
      const prevSig = invoice.signatureHmac;
      const prevHistory = Array.isArray(invoice.history) ? [...invoice.history] : [];
      const nowIso = new Date().toISOString();
      const actorName = req.authUser?.email || 'Admin NAYOpro';

      invoice.status = 'ANNULEE';
      invoice.paymentStatus = 'ANNULEE';
      invoice.cancelledAt = nowIso;
      invoice.cancelledBy = actorName;
      invoice.cancellationReason = reason;
      const entry: InvoiceHistoryEntry = {
        id: `ih-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        action: 'ANNULATION',
        note: `Facture annulée : ${reason}`,
        actorName,
        actorRole: 'ADMIN',
        previousAmountCdf: invoice.amountCdf,
        createdAt: nowIso,
      };
      invoice.history = [entry, ...prevHistory];
      invoice.signatureHmac = computeInvoiceSignature(invoice);

      if (!saveDatabase()) {
        invoice.status = prevStatus;
        invoice.paymentStatus = prevPayStatus;
        invoice.cancelledAt = undefined;
        invoice.cancelledBy = undefined;
        invoice.cancellationReason = undefined;
        invoice.signatureHmac = prevSig;
        invoice.history = prevHistory;
        res.status(503).json({ error: 'Enregistrement indisponible. Annulation non sauvegardée.' });
        return;
      }

      notifyAdminClientEvent(db, {
        type: 'FACTURE',
        dedupeKey: `inv_cancel:${invoice.id}`,
        title: `Facture annulée ${invoice.invoiceNumber}`,
        summary: `Motif : ${reason}`,
        clientName: invoice.clientName,
        refCode: invoice.invoiceNumber,
        targetMenu: 'quotes',
      });

      res.json({ invoice, message: `Facture ${invoice.invoiceNumber} annulée et archivée.` });
    }
  );

  app.post(
    '/api/admin/invoices/:id/correct',
    requireAuth,
    requireRole('ADMIN'),
    (req: AuthenticatedRequest, res: Response) => {
      const db = getDb();
      const invoice = (db.invoices || []).find((inv) => inv.id === req.params.id);
      if (!invoice) {
        res.status(404).json({ error: 'Facture introuvable.' });
        return;
      }
      if (invoice.status === 'ANNULEE') {
        res.status(409).json({ error: 'Une facture annulée ne peut plus être corrigée.' });
        return;
      }
      const nextAmountCdf = Math.round(Number(req.body?.amountCdf));
      const reason = sanitizeText(req.body?.reason, 300);
      if (!Number.isFinite(nextAmountCdf) || nextAmountCdf <= 0) {
        res.status(400).json({ error: 'Nouveau montant invalide.' });
        return;
      }
      if (reason.length < 5) {
        res.status(400).json({ error: 'Un motif de correction (min 5 caractères) est obligatoire.' });
        return;
      }

      const prevAmount = invoice.amountCdf;
      const prevSig = invoice.signatureHmac;
      const prevHistory = Array.isArray(invoice.history) ? [...invoice.history] : [];
      const nowIso = new Date().toISOString();
      const actorName = req.authUser?.email || 'Admin NAYOpro';

      invoice.amountCdf = nextAmountCdf;
      const entry: InvoiceHistoryEntry = {
        id: `ih-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        action: 'CORRECTION',
        note: `Correction autorisée : ${reason}`,
        actorName,
        actorRole: 'ADMIN',
        previousAmountCdf: prevAmount,
        nextAmountCdf,
        createdAt: nowIso,
      };
      invoice.history = [entry, ...prevHistory];
      invoice.signatureHmac = computeInvoiceSignature(invoice);

      if (!saveDatabase()) {
        invoice.amountCdf = prevAmount;
        invoice.signatureHmac = prevSig;
        invoice.history = prevHistory;
        res.status(503).json({ error: 'Enregistrement indisponible. Correction annulée.' });
        return;
      }

      res.json({ invoice, message: `Correction enregistrée avec historique sur ${invoice.invoiceNumber}.` });
    }
  );

  // =========================================================================
  // 3. PAYS & MONNAIES (PROPOSITION, CONFIRMATION UTILISATEUR, TAUX HONNÊTES)
  // =========================================================================
  app.get('/api/preferences/locale', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const detectedCountry = detectCountryHeaderSync(req) || 'CD';
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const savedCountry = user?.preferredCountry || user?.countryCode;
    const proposal = computeLocaleProposal(savedCountry || detectedCountry);
    const hasAdminRate = Boolean(db.exchangeRates?.updatedAt) || db.exchangeRates?.rateSource === 'admin';

    res.json({
      detectedCountry,
      confirmedCountry: user?.preferredCountry || null,
      confirmedCurrency: user?.preferredCurrency || null,
      preferredLanguage: user?.preferredLanguage || null,
      proposedCountry: proposal.countryCode,
      proposedCurrency: proposal.suggestedCurrency,
      supportsLocalCurrency: proposal.supportsLocal,
      referenceCurrencies: ['USD', 'EUR'],
      cdfForced: false,
      exchangeRates: {
        usdToCdf: db.exchangeRates?.usdToCdf || 2300,
        eurToCdf: db.exchangeRates?.eurToCdf || 2650,
        rateSource: hasAdminRate ? 'admin' : 'indicatif',
        officialConfirmed: hasAdminRate,
        updatedAt: db.exchangeRates?.updatedAt || null,
        disclaimer: hasAdminRate
          ? 'Taux de référence saisi par l’Admin NAYOpro.'
          : 'Taux indicatif interne (non officiel tant que l’Admin n’a pas validé le taux du jour).',
      },
    });
  });

  app.patch('/api/preferences/locale', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    const country = sanitizeText(req.body?.country, 10).toUpperCase();
    const currency = sanitizeText(req.body?.currency, 10).toUpperCase();
    if (!/^[A-Z]{2}$/.test(country)) {
      res.status(400).json({ error: 'Code pays invalide (2 lettres ISO attendues, ex: CD, FR, BE, US).' });
      return;
    }
    if (!VALID_CURRENCY_CODES.has(currency)) {
      res.status(400).json({ error: 'Monnaie non prise en charge.' });
      return;
    }

    const prevCountry = user.preferredCountry;
    const prevCurrency = user.preferredCurrency;
    const prevConfirmedAt = user.countryConfirmedAt;

    user.preferredCountry = country;
    user.preferredCurrency = currency;
    user.countryConfirmedAt = new Date().toISOString();

    if (!saveDatabase()) {
      user.preferredCountry = prevCountry;
      user.preferredCurrency = prevCurrency;
      user.countryConfirmedAt = prevConfirmedAt;
      res.status(503).json({ error: 'Enregistrement impossible. Préférences non sauvegardées.' });
      return;
    }

    res.json({
      user: sanitizeUser(user),
      preferredCountry: user.preferredCountry,
      preferredCurrency: user.preferredCurrency,
      confirmedAt: user.countryConfirmedAt,
      message: `Pays (${country}) et monnaie (${currency}) enregistrés dans votre compte.`,
    });
  });

  app.patch('/api/preferences/language', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    const ALLOWED_LANGS = new Set(['fr', 'en', 'ln', 'sw', 'pt', 'es']);
    const nextLang = sanitizeText(req.body?.language, 8).toLowerCase();
    if (!ALLOWED_LANGS.has(nextLang)) {
      res.status(400).json({ error: 'Langue non prise en charge (fr, en, ln, sw, pt, es).' });
      return;
    }
    const prevLang = user.preferredLanguage;
    user.preferredLanguage = nextLang as 'fr' | 'en' | 'ln' | 'sw' | 'pt' | 'es';
    if (!saveDatabase()) {
      user.preferredLanguage = prevLang;
      res.status(503).json({ error: 'Enregistrement impossible. Langue non sauvegardée.' });
      return;
    }
    res.json({
      user: sanitizeUser(user),
      preferredLanguage: user.preferredLanguage,
      message: `Langue (${nextLang.toUpperCase()}) enregistrée dans votre compte.`,
    });
  });

  // =========================================================================
  // 4. NOTIFICATIONS UTILISATEUR HONNÊTES ET SANS DOUBLONS
  // =========================================================================
  app.get('/api/notifications/my', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    type UserNotif = {
      id: string;
      dedupeKey: string;
      category: string;
      title: string;
      summary: string;
      createdAt: string;
      verified: true;
    };

    const seen = new Set<string>();
    const items: UserNotif[] = [];
    const pushUnique = (n: UserNotif) => {
      if (seen.has(n.dedupeKey)) return;
      seen.add(n.dedupeKey);
      items.push(n);
    };

    // Factures
    for (const inv of db.invoices || []) {
      if (inv.clientId !== user.id && !(user.providerId && inv.providerId === user.providerId)) continue;
      const st = inv.status === 'ANNULEE' ? 'Annulée' : inv.paymentStatus === 'PAYEE_CONFIRMEE' ? 'Payée (confirmée)' : 'En attente de paiement';
      pushUnique({
        id: `un-inv-${inv.id}`,
        dedupeKey: `inv:${inv.id}:${st}`,
        category: 'FACTURE',
        title: `Facture ${inv.invoiceNumber}`,
        summary: `${inv.service} · ${st}`,
        createdAt: inv.createdAt,
        verified: true,
      });
    }

    // Commandes matériaux
    for (const o of db.materialOrders || []) {
      if (o.clientId !== user.id) continue;
      pushUnique({
        id: `un-ord-${o.id}`,
        dedupeKey: `ord:${o.id}:${o.status}`,
        category: 'COMMANDE',
        title: `Commande ${o.orderNumber || o.id}`,
        summary: `${o.materialName} · Statut : ${o.status}`,
        createdAt: o.updatedAt || o.createdAt,
        verified: true,
      });
    }

    // Candidatures emploi
    for (const a of db.applications || []) {
      if (a.candidateUserId !== user.id) continue;
      pushUnique({
        id: `un-app-${a.id}`,
        dedupeKey: `app:${a.id}:${a.status}`,
        category: 'CANDIDATURE',
        title: `Candidature : ${a.jobTitle}`,
        summary: `${a.companyName} · Statut : ${a.status}`,
        createdAt: a.createdAt,
        verified: true,
      });
    }

    // Expiration abonnement prestataire / vendeur / entreprise
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) : undefined;
    if (provider && provider.subscriptionStatus === 'EXPIRÉ') {
      pushUnique({
        id: `un-exp-${provider.id}`,
        dedupeKey: `exp:${provider.id}:${provider.subscriptionEndAt || ''}`,
        category: 'EXPIRATION',
        title: 'Abonnement expiré',
        summary: 'Votre compte est conservé 90 jours dans la corbeille avant toute décision. Renouvelez pour reprendre.',
        createdAt: provider.trashedAt || provider.subscriptionEndAt || new Date().toISOString(),
        verified: true,
      });
    }

    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    res.json({ notifications: items.slice(0, 50) });
  });
}
