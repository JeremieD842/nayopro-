// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { Express, Response } from 'express';
import { inferContinentFromCountry, normalizeSecretAdZone } from '../src/lib/geoZone.ts';
import { validateStrictPhone } from '../shared/phoneValidation.ts';
import { AD_PRICING } from '../src/data/kinshasaData.ts';
import {
  SUBSCRIPTION_CATEGORIES,
  convertFromCdf,
  extractCdfFromLabel,
  findCategoryForAmount,
  getOperatorsForCurrency,
  getSubscriptionPriceForCategory,
  matchesOfficialRecipient,
  normalizeRefKey,
  normalizePhoneDigits,
  resolveSubscriptionConfig,
  validateOperatorReferenceFormat,
} from '../src/lib/currencyMath.ts';
import {
  ADMIN_SUPPORT_PHONE,
  DATA_DIR,
  addAdminLog,
  computePlatformStats,
  generateNextMatricule,
  getDb,
  getPartnerExpiryAlerts,
  recordTraceability,
  resolveBillboardAds,
  sanitizeUser,
  saveDatabase,
  syncLinkedClientExpertRecords,
} from './store.ts';
import type {
  AdComment,
  AdCommentReply,
  AdMediaItem,
  AdMediaType,
  AdPlanDays,
  AdPosition,
  BillboardAd,
  CurrencyCode,
  FileMetadataRecord,
  FileSourceCategory,
  FileStorageProvider,
  FileTrashRecord,
  FraudReasonCode,
  InvoiceRecord,
  MarketingPoster,
  MaterialVisualKey,
  PartnerItem,
  PaymentOperator,
  PosterFormat,
  PosterTemplate,
  SubscriptionCategoryCode,
  SubscriptionPayment,
} from '../src/types.ts';
import {
  type AuthenticatedRequest,
  blockUserAndRecordFraud,
  checkPublicActionRateLimit,
  getClientFingerprint,
  isSafeAttachmentDataUrl,
  isSafeMediaDataUrl,
  isSafeRemoteMediaUrl,
  optionalAuth,
  readServerFirebaseConfig,
  requireAuth,
  requireRole,
  resolveTrustedPublicOrigin,
  sanitizeText,
  triggerAutomaticBackup,
} from './serverContext.ts';

export function registerPubsRoutes(app: Express): void {
  app.get('/api/provider/dashboard', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }
    const quotes = provider.subscriptionStatus === 'ACTIF' ? db.quotes.filter((q) => q.providerId === provider.id) : [];
    const reviews = db.reviews.filter((r) => r.providerId === provider.id && !r.hidden);
    const payments = db.payments.filter((p) => p.providerId === provider.id);
    const jobs = provider.accountType === 'ENTREPRISE' ? db.jobs.filter((j) => j.companyId === provider.id) : [];
    const applications =
      provider.accountType === 'ENTREPRISE' ? db.applications.filter((a) => a.companyId === provider.id) : [];
    const products = db.materials.filter((m) => m.sellerId === provider.id);
    const ads = db.billboardAds.filter((a) => a.providerId === provider.id);

    res.json({
      provider,
      quotes,
      reviews,
      payments,
      jobs,
      applications,
      products,
      ads,
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      exchangeRates: db.exchangeRates,
    });
  });

  app.post('/api/seller/products', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider || (provider.accountCategory !== 'VENDEUR' && provider.accountCategory !== 'ENTREPRISE' && provider.accountCategory !== 'EXPERT')) {
      res.status(403).json({ error: 'Réservé aux Vendeurs Marché, Locations et Entreprises.' });
      return;
    }
    const existingSellerProducts = db.materials.filter((m) => m.sellerId === provider.id);
    if (provider.subscriptionStatus !== 'ACTIF' && existingSellerProducts.length >= 1) {
      res.status(403).json({
        error: 'Niveau 1 limité à 1 produit. Activez votre compte (Niveau 2) pour publier des produits illimités.',
      });
      return;
    }
    const name = sanitizeText(req.body?.name, 120);
    const category = sanitizeText(req.body?.category, 60) || 'Matériaux';
    const unit = sanitizeText(req.body?.unit, 40) || 'Unité';
    const priceCdf = Number(req.body?.priceCdf);
    const province = sanitizeText(req.body?.province, 60) || provider.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || provider.commune;
    const stockCommune = sanitizeText(req.body?.stockCommune, 60) || commune;
    const stockQuantityLabel = sanitizeText(req.body?.stockQuantityLabel, 80) || undefined;
    const deliveryToday = Boolean(req.body?.deliveryToday);
    const isRental = Boolean(req.body?.isRental);
    const pricePerHourCdf = Number(req.body?.pricePerHourCdf) > 0 ? Math.round(Number(req.body.pricePerHourCdf)) : undefined;
    const pricePerDayCdf = Number(req.body?.pricePerDayCdf) > 0 ? Math.round(Number(req.body.pricePerDayCdf)) : undefined;
    const cautionCdf = Number(req.body?.cautionCdf) > 0 ? Math.round(Number(req.body.cautionCdf)) : undefined;
    const description = sanitizeText(req.body?.description, 300) || `Produit disponible (${province}).`;
    const visualRaw = sanitizeText(req.body?.visualKey, 20) as MaterialVisualKey;
    const allowedVisuals: MaterialVisualKey[] = [
      'sable',
      'ciment',
      'caillasse',
      'bois',
      'toles',
      'fer',
      'gravier',
      'briques',
      'peinture',
      'carrelage',
    ];
    const visualKey = allowedVisuals.includes(visualRaw) ? visualRaw : 'ciment';

    if (!name || !Number.isFinite(priceCdf) || priceCdf <= 0) {
      res.status(400).json({ error: 'Nom du produit et prix en CDF valides requis.' });
      return;
    }

    const material = {
      id: `mat-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      sellerId: provider.id,
      name,
      category,
      unit,
      priceCdf: Math.round(priceCdf),
      supplier: provider.name,
      sellerPhone: provider.phone,
      province,
      commune,
      stockCommune,
      stockQuantityLabel,
      deliveryToday,
      isRental,
      pricePerHourCdf,
      pricePerDayCdf,
      cautionCdf,
      visualKey,
      description,
      inStock: true,
      statut: 'en_attente',
      status: 'en_attente',
      approved: false,
      visible: false,
    };
    db.materials.unshift(material);
    saveDatabase();
    res.status(201).json({ material });
  });

  app.patch('/api/seller/products/:id', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const mat = db.materials.find((m) => m.id === req.params.id && m.sellerId === user?.providerId);
    if (!mat) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 120)) mat.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.priceCdf === 'number' && req.body.priceCdf > 0) mat.priceCdf = Math.round(req.body.priceCdf);
    if (typeof req.body?.unit === 'string' && sanitizeText(req.body.unit, 40)) mat.unit = sanitizeText(req.body.unit, 40);
    if (typeof req.body?.stockQuantityLabel === 'string') mat.stockQuantityLabel = sanitizeText(req.body.stockQuantityLabel, 80);
    if (typeof req.body?.deliveryToday === 'boolean') mat.deliveryToday = req.body.deliveryToday;
    if (typeof req.body?.inStock === 'boolean') mat.inStock = req.body.inStock;
    if (typeof req.body?.description === 'string') mat.description = sanitizeText(req.body.description, 300);
    saveDatabase();
    res.json({ material: mat });
  });

  app.delete('/api/seller/products/:id', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const idx = db.materials.findIndex((m) => m.id === req.params.id && m.sellerId === user?.providerId);
    if (idx === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    db.materials.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });

  // NIVEAU 2 VÉRIFICATION EXPERT / VENDEUR + CONFIRMATION PAIEMENT FACTURE PHASE 1
  app.post('/api/provider/level2-verify', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }
    const workPhotos = Array.isArray(req.body?.workPhotos)
      ? req.body.workPhotos.map((x: unknown) => isSafeAttachmentDataUrl(x)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 6)
      : provider.workPhotos || [];
    const idDocumentDataUrl = isSafeAttachmentDataUrl(req.body?.idDocumentDataUrl) || provider.idDocumentDataUrl;
    const verificationVideoDataUrl = isSafeMediaDataUrl(req.body?.verificationVideoDataUrl) || provider.verificationVideoDataUrl;
    const regulatedCertDataUrl = isSafeAttachmentDataUrl(req.body?.regulatedCertDataUrl) || provider.regulatedCertDataUrl;
    const vehicleDocsDataUrl = isSafeAttachmentDataUrl(req.body?.vehicleDocsDataUrl) || provider.vehicleDocsDataUrl;

    if (!idDocumentDataUrl && !verificationVideoDataUrl && workPhotos.length === 0) {
      res.status(400).json({ error: 'Ajoutez votre pièce d’identité (ou courte vidéo métier) et une photo de réalisation.' });
      return;
    }
    provider.workPhotos = workPhotos;
    provider.idDocumentDataUrl = idDocumentDataUrl;
    provider.verificationVideoDataUrl = verificationVideoDataUrl;
    provider.regulatedCertDataUrl = regulatedCertDataUrl;
    provider.vehicleDocsDataUrl = vehicleDocsDataUrl;
    provider.verificationTier = 'SOUMIS';
    saveDatabase();
    res.json({ provider, message: 'Dossier Niveau 2 envoyé au Fondateur pour badge « EXPERT VÉRIFIÉ ».' });
  });

  app.post('/api/provider/quotes/:id/confirm-payment', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const quote = db.quotes.find((q) => q.id === req.params.id && q.providerId === provider?.id);
    if (!provider || !quote) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Espèces') as InvoiceRecord['paymentMethod'];
    const afterPhotos = Array.isArray(req.body?.afterPhotos)
      ? req.body.afterPhotos.map((x: unknown) => isSafeAttachmentDataUrl(x)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 3)
      : [];
    let invoice = quote.invoiceId ? db.invoices.find((inv) => inv.id === quote.invoiceId) || null : null;
    if (!invoice) {
      const amountCdf = quote.proposal?.totalCdf || extractCdfFromLabel(quote.budgetCdf) || 50000;
      const invoiceNumber = generateNextMatricule('FAC');
      invoice = {
        id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        invoiceNumber,
        quoteId: quote.id,
        clientId: quote.clientId,
        clientName: quote.clientName,
        clientMatricule: quote.clientMatricule || 'NAYO-CL-0000',
        clientPhone: quote.clientPhone,
        providerId: provider.id,
        providerName: provider.name,
        providerMatricule: provider.matricule || 'NAYO-EX-0000',
        providerPhone: provider.phone,
        service: quote.service,
        description: quote.proposal?.description || quote.details,
        amountCdf,
        currency: 'CDF',
        paymentMethod,
        tvaApplicable: false,
        beforePhotos: quote.photosDataUrls || [],
        afterPhotos,
        locked: true,
        disputeFlagged: false,
        createdAt: new Date().toISOString(),
      };
      db.invoices.unshift(invoice);
      quote.invoiceId = invoice.id;
      provider.declaredRevenueCdf += amountCdf;
      recordTraceability({
        category: 'FACTURE',
        actorUserId: user?.id,
        actorName: provider.name,
        actorMatricule: provider.matricule,
        targetName: quote.clientName,
        targetMatricule: quote.clientMatricule,
        summary: `Paiement reçu confirmé (${paymentMethod}) -> Facture ${invoiceNumber} générée (TVA non applicable).`,
        refCode: invoiceNumber,
      });
    }
    quote.status = 'Terminée';
    quote.locked = true;
    saveDatabase();
    res.json({ quote, invoice, provider });
  });

  app.patch('/api/provider/availability', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }
    const availability = req.body?.availability === 'Occupé' ? 'Occupé' : 'Disponible';
    provider.availability = availability;
    provider.dispoNow = availability === 'Disponible';
    saveDatabase();
    res.json({ provider });
  });

  app.patch('/api/provider/profile', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }
    if (typeof req.body?.description === 'string') provider.description = sanitizeText(req.body.description, 800);
    if (typeof req.body?.priceLabel === 'string') provider.priceLabel = sanitizeText(req.body.priceLabel, 60);
    let updatedPhoneRaw: string | null = null;
    if (typeof req.body?.phone === 'string') {
      const rawPhone = sanitizeText(req.body.phone, 40);
      const phoneCheck = validateStrictPhone(rawPhone, {
        required: false,
        countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
        dialCode: typeof req.body?.dialCode === 'string' ? req.body.dialCode : undefined,
      });
      if (!phoneCheck.ok) {
        res.status(400).json({ error: phoneCheck.error });
        return;
      }
      const norm = phoneCheck.normalized;
      const canonical = phoneCheck.canonical;
      if (norm.length >= 9) {
        const conflict = db.users.find(
          (u) =>
            u.id !== user?.id &&
            u.role !== 'ADMIN' &&
            !u.inactiveCleanedAt &&
            (!user?.linkedPersonId || u.linkedPersonId !== user.linkedPersonId) &&
            u.providerId !== provider.id &&
            normalizePhoneDigits(u.phone).slice(-9) === norm.slice(-9)
        );
        if (conflict) {
          res.status(409).json({ error: 'Ce numéro de téléphone est déjà attribué à un autre compte.' });
          return;
        }
      }
      provider.phone = canonical;
      provider.whatsapp = canonical;
      if (user) user.phone = canonical;
      updatedPhoneRaw = canonical;
    }
    if (typeof req.body?.province === 'string') {
      provider.province = sanitizeText(req.body.province, 60);
      if (user) user.province = provider.province;
    }
    if (typeof req.body?.commune === 'string') {
      provider.commune = sanitizeText(req.body.commune, 60);
      if (user) user.commune = provider.commune;
    }
    if (typeof req.body?.quartier === 'string') provider.quartier = sanitizeText(req.body.quartier, 80);
    if (typeof req.body?.gpsLat === 'number' && typeof req.body?.gpsLng === 'number') {
      const lat = req.body.gpsLat;
      const lng = req.body.gpsLng;
      if (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180) {
        provider.gpsLat = Number(lat.toFixed(5));
        provider.gpsLng = Number(lng.toFixed(5));
      }
    }
    if (Array.isArray(req.body?.commercialOffers)) {
      provider.commercialOffers = req.body.commercialOffers.map((o: unknown) => sanitizeText(o, 200)).filter(Boolean).slice(0, 6);
    }
    syncLinkedClientExpertRecords(db, {
      userId: user?.id,
      providerId: provider.id,
      ...(updatedPhoneRaw !== null
        ? updatedPhoneRaw
          ? { forcePhone: updatedPhoneRaw }
          : { clearPhone: true }
        : {}),
    });
    saveDatabase();
    res.json({ provider, ...(user ? { user: sanitizeUser(user) } : {}) });
  });

  app.patch('/api/provider/quotes/:id', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!provider || !quote || quote.providerId !== provider.id) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const allowed = ['Acceptée', 'Terminée', 'Refusée'] as const;
    const status = req.body?.status;
    if (!allowed.includes(status)) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    quote.status = status;
    if (status === 'Terminée' && Number(req.body?.revenueCdf) > 0) {
      provider.declaredRevenueCdf += Number(req.body.revenueCdf);
    }
    saveDatabase();
    res.json({ quote, provider });
  });

  app.post('/api/provider/report-fraud', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Action désactivée en mode Aperçu Client.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const operator = sanitizeText(req.body?.operator, 40) || 'M-Pesa';
    const transactionRef = sanitizeText(req.body?.transactionRef, 80) || 'INCONNU';
    const reasonCode = (sanitizeText(req.body?.reasonCode, 40) || 'PIRACY_ATTEMPT') as FraudReasonCode;
    const detail = sanitizeText(req.body?.detail, 500) || 'Tentative de fraude détectée';
    const paidAmountCdf = typeof req.body?.paidAmountCdf === 'number' ? Number(req.body.paidAmountCdf) : undefined;
    const recipientPhone = sanitizeText(req.body?.recipientPhone, 40) || undefined;

    const attempt = blockUserAndRecordFraud(db, user, provider, {
      operator,
      transactionRef,
      paidAmountCdf,
      recipientPhone,
      reasonCode,
      detail,
    });

    res.status(403).json({
      error: 'Compte Bloqué - Tentative de fraude',
      code: 'ACCOUNT_BLOCKED_FRAUD',
      attempt,
    });
  });

  app.post('/api/provider/subscription-proof', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider || !user) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }

    // PAIEMENT UNIQUEMENT EN FRANCS CONGOLAIS (CDF)
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    if (currencyRaw && currencyRaw !== 'CDF') {
      res.status(400).json({ error: 'Paiement en Francs Congolais uniquement (CDF).' });
      return;
    }
    const currency: CurrencyCode = 'CDF';
    const validOps: PaymentOperator[] = ['M-Pesa', 'Orange Money', 'Airtel Money'];
    const operatorRaw = (sanitizeText(req.body?.operator, 40) || 'M-Pesa') as PaymentOperator;
    if (!validOps.includes(operatorRaw)) {
      res.status(400).json({
        error: 'Paiement en CDF uniquement via Vodacom M-Pesa, Orange Money ou Airtel Money.',
      });
      return;
    }

    const resolvedCfg = resolveSubscriptionConfig(db.subscriptionConfig);
    const categoryCodeRaw = sanitizeText(req.body?.categoryCode, 5).toUpperCase();
    const categoryCode: SubscriptionCategoryCode =
      categoryCodeRaw === 'A' || categoryCodeRaw === 'B' || categoryCodeRaw === 'C' ? categoryCodeRaw : 'C';
    const catMeta = SUBSCRIPTION_CATEGORIES[categoryCode];
    const durationDays = catMeta.durationDays;

    const expectedAmountCdf = getSubscriptionPriceForCategory(resolvedCfg, provider.accountCategory, null, categoryCode);
    const submissionModeRaw = sanitizeText(req.body?.submissionMode, 20).toUpperCase();
    const isManualRef = submissionModeRaw === 'MANUAL_REF';
    const rawPaidAmt = req.body?.paidAmountCdf ?? req.body?.montant;
    const paidAmountCdf = Number.isFinite(Number(rawPaidAmt)) && Number(rawPaidAmt) > 0
      ? Math.round(Number(rawPaidAmt))
      : isManualRef
        ? expectedAmountCdf
        : Math.round(Number(rawPaidAmt));
    const payerPhone = sanitizeText(req.body?.telephonePaiement || req.body?.payerPhone, 40);
    const telephoneInscription = sanitizeText(req.body?.telephoneInscription || user.phone || provider.phone, 40) || undefined;
    const recipientPhoneInput = sanitizeText(req.body?.recipientPhone, 40) || undefined;
    const recipientNameInput = sanitizeText(req.body?.recipientName, 120) || undefined;
    const transactionRef = sanitizeText(req.body?.referenceTransaction || req.body?.transactionRef, 80);
    const proofImageName = sanitizeText(req.body?.proofImageName, 120) || undefined;
    const proofDataUrl = isSafeAttachmentDataUrl(req.body?.captureUrl || req.body?.proofDataUrl);
    const rawProofHash = sanitizeText(req.body?.proofHash, 128);
    const proofFileModifiedAt = Number(req.body?.proofFileModifiedAt);
    const screenshotWidth = Number(req.body?.screenshotWidth) || 0;
    const screenshotHeight = Number(req.body?.screenshotHeight) || 0;

    if (!isManualRef && !proofDataUrl) {
      res.status(400).json({ error: "Capture d'écran OBLIGATOIRE du SMS complet pour valider votre paiement." });
      return;
    }
    if (payerPhone.replace(/\D/g, '').length < 8) {
      res.status(400).json({ error: 'Numéro Mobile Money qui a payé requis (au moins 8 chiffres).' });
      return;
    }
    if (transactionRef.length < 3) {
      res.status(400).json({ error: 'Veuillez indiquer la référence exacte copiée depuis votre SMS.' });
      return;
    }

    // Anti-spam : max 5 soumissions par numéro / heure et max 10 par compte / heure
    const normPayerForLimit = normalizePhoneDigits(payerPhone) || payerPhone.replace(/\D/g, '');
    const phoneRate = checkPublicActionRateLimit(`sub-proof-phone:${normPayerForLimit}`, 5, 60 * 60 * 1000);
    if (!phoneRate.allowed) {
      res.status(429).json({
        error: `Limite anti-spam atteinte (max 5 soumissions par numéro et par heure). Réessayez dans ${Math.ceil(phoneRate.retryAfterSec / 60)} min.`,
        retryAfterSec: phoneRate.retryAfterSec,
      });
      return;
    }
    const userRate = checkPublicActionRateLimit(`sub-proof-user:${user.id}`, 10, 60 * 60 * 1000);
    if (!userRate.allowed) {
      res.status(429).json({
        error: `Limite anti-spam atteinte pour votre compte. Réessayez dans ${Math.ceil(userRate.retryAfterSec / 60)} min.`,
        retryAfterSec: userRate.retryAfterSec,
      });
      return;
    }

    const serverProofHash = proofDataUrl ? crypto.createHash('sha256').update(proofDataUrl).digest('hex') : undefined;
    const finalProofHash = rawProofHash || serverProofHash;
    const normRef = normalizeRefKey(transactionRef);

    // C) CAPTURE COMPLÈTE & INTÉGRITÉ (uniquement si mode capture d'écran)
    if (
      !isManualRef &&
      proofDataUrl &&
      ((screenshotWidth > 0 && screenshotWidth < 220) ||
        (screenshotHeight > 0 && screenshotHeight < 220) ||
        proofDataUrl.length < 5000)
    ) {
      const attempt = blockUserAndRecordFraud(db, user, provider, {
        operator: operatorRaw,
        transactionRef: normRef,
        paidAmountCdf,
        recipientPhone: recipientPhoneInput,
        reasonCode: 'INCOMPLETE_CAPTURE',
        detail: `CAPTURE INCOMPLÈTE (${screenshotWidth}x${screenshotHeight} px, taille ${proofDataUrl.length} caractères)`,
      });
      res.status(403).json({
        error: 'CAPTURE INCOMPLÈTE',
        code: 'ACCOUNT_BLOCKED_FRAUD',
        attempt,
      });
      return;
    }

    // 8. FORMAT DE RÉFÉRENCE SELON OPÉRATEUR
    const refFormat = validateOperatorReferenceFormat(operatorRaw, transactionRef);
    if (!refFormat.valid && !isManualRef) {
      const attempt = blockUserAndRecordFraud(db, user, provider, {
        operator: operatorRaw,
        transactionRef: normRef,
        paidAmountCdf,
        recipientPhone: recipientPhoneInput,
        reasonCode: 'INVALID_FORMAT',
        detail: `Format de référence SMS ${operatorRaw} invalide : "${transactionRef}". ${refFormat.expectedHint}`,
      });
      res.status(403).json({
        error: `Format de référence SMS ${operatorRaw} incorrect. ${refFormat.expectedHint}`,
        code: 'ACCOUNT_BLOCKED_FRAUD',
        attempt,
      });
      return;
    }
    if (!refFormat.valid && isManualRef && normRef.length < 5) {
      res.status(400).json({
        error: `Référence SMS trop courte ou invalide. ${refFormat.expectedHint}`,
      });
      return;
    }

    // C) DESTINATAIRE
    if (!isManualRef && (recipientPhoneInput || recipientNameInput)) {
      const recipCheck = matchesOfficialRecipient(
        resolvedCfg.paymentNumbers,
        operatorRaw,
        recipientPhoneInput,
        recipientNameInput
      );
      if (!recipCheck.ok) {
        const attempt = blockUserAndRecordFraud(db, user, provider, {
          operator: operatorRaw,
          transactionRef: normRef,
          paidAmountCdf,
          recipientPhone: recipientPhoneInput,
          reasonCode: 'WRONG_RECIPIENT',
          detail: `PAIEMENT ENVOYÉ AU MAUVAIS NUMÉRO (${recipientPhoneInput || ''} ${recipientNameInput || ''})`,
        });
        res.status(403).json({
          error: 'PAIEMENT ENVOYÉ AU MAUVAIS NUMÉRO',
          code: 'ACCOUNT_BLOCKED_FRAUD',
          attempt,
        });
        return;
      }
    }

    // D) DATE : Si trop vieille (> 7 jours) -> FACTURE EXPIRÉE + BLOQUE
    if (!isManualRef && Number.isFinite(proofFileModifiedAt) && proofFileModifiedAt > 0) {
      const ageMs = Date.now() - proofFileModifiedAt;
      if (ageMs > 7 * 86400 * 1000) {
        const attempt = blockUserAndRecordFraud(db, user, provider, {
          operator: operatorRaw,
          transactionRef: normRef,
          paidAmountCdf,
          recipientPhone: recipientPhoneInput,
          reasonCode: 'EXPIRED_RECEIPT',
          detail: 'FACTURE EXPIRÉE (> 7 jours)',
        });
        res.status(403).json({
          error: 'FACTURE EXPIRÉE',
          code: 'ACCOUNT_BLOCKED_FRAUD',
          attempt,
        });
        return;
      }
    }

    // B) RÉFÉRENCE UNIQUE (1 SEULE UTILISATION À VIE) & CAPTURE UNIQUE
    const existingUsedPayment = db.payments.find(
      (p) =>
        normalizeRefKey(p.referenceTransaction || p.transactionRef) === normRef ||
        (finalProofHash && p.proofHash && p.proofHash === finalProofHash) ||
        (proofDataUrl && p.proofDataUrl && p.proofDataUrl === proofDataUrl)
    );
    if (existingUsedPayment) {
      const usedName = existingUsedPayment.nomExpert || existingUsedPayment.providerName || 'Membre NAYOpro';
      const usedDate = existingUsedPayment.createdAt ? existingUsedPayment.createdAt.slice(0, 10) : 'date antérieure';
      const fraudMsg = `RÉFÉRENCE DÉJÀ UTILISÉE par ${usedName} le ${usedDate} - TENTATIVE DE FRAUDE`;
      if (!isManualRef) {
        const attempt = blockUserAndRecordFraud(db, user, provider, {
          operator: operatorRaw,
          transactionRef: normRef,
          paidAmountCdf,
          recipientPhone: recipientPhoneInput,
          reasonCode: 'DUPLICATE_REF',
          detail: fraudMsg,
        });
        res.status(403).json({
          error: fraudMsg,
          code: 'ACCOUNT_BLOCKED_FRAUD',
          attempt,
        });
      } else {
        res.status(409).json({
          error: fraudMsg,
          code: 'DUPLICATE_REF',
        });
      }
      return;
    }

    // A) MONTANT / CATÉGORIE
    if (!isManualRef && (!Number.isFinite(paidAmountCdf) || paidAmountCdf !== expectedAmountCdf)) {
      const matchingOtherCategory = findCategoryForAmount(resolvedCfg, provider.accountCategory, paidAmountCdf);
      if (matchingOtherCategory) {
        const otherMeta = SUBSCRIPTION_CATEGORIES[matchingOtherCategory];
        res.status(422).json({
          code: 'CATEGORY_MISMATCH',
          chosenCategory: categoryCode,
          suggestedCategory: matchingOtherCategory,
          suggestedCategoryLabel: otherMeta.fullLabel,
          expectedAmountCdf,
          paidAmountCdf,
          message: `ATTENTION - Tu as choisi ${catMeta.fullLabel} = ${expectedAmountCdf.toLocaleString('fr-FR')} CDF, mais ta capture montre ${paidAmountCdf.toLocaleString('fr-FR')} CDF. Ce montant correspond à ${otherMeta.fullLabel} = ${paidAmountCdf.toLocaleString('fr-FR')} CDF. Veux-tu changer pour ${otherMeta.fullLabel} ?`,
        });
        return;
      }
      const prices = resolvedCfg.categoryPricing[provider.accountCategory];
      res.status(400).json({
        code: 'WRONG_AMOUNT',
        error: `MONTANT INCORRECT - Aucune catégorie ne correspond à ${paidAmountCdf ? paidAmountCdf.toLocaleString('fr-FR') : '0'} CDF. Voici les prix : Catégorie A = 1S = ${prices.A.toLocaleString('fr-FR')} CDF | Catégorie B = 15 JRS = ${prices.B.toLocaleString('fr-FR')} CDF | Catégorie C = 1 MOIS = ${prices.C.toLocaleString('fr-FR')} CDF. Choisis la bonne catégorie.`,
        prices,
      });
      return;
    }

    const submittedAtIso = new Date().toISOString();
    const normPayerDigits = normalizePhoneDigits(payerPhone);
    const canonicalPayerPhone = normPayerDigits.length >= 9 ? `+${normPayerDigits}` : payerPhone;
    const verificationSummary = isManualRef
      ? `Référence SMS soumise (${catMeta.shortLabel}) — Payé depuis ${canonicalPayerPhone}`
      : `MONTANT CORRECT - ${catMeta.shortLabel} confirmée`;

    const requestedPaymentId = sanitizeText(req.body?.id, 100);
    const payment: SubscriptionPayment = {
      id: requestedPaymentId && /^abo-|^pay-/.test(requestedPaymentId)
        ? requestedPaymentId
        : `pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId: provider.id,
      expertId: provider.id,
      userId: user.id,
      accountUserId: user.id,
      matricule: provider.matricule || user.matricule,
      providerName: provider.name,
      nomExpert: provider.name,
      accountType: provider.accountType,
      accountCategory: provider.accountCategory,
      categoryCode,
      categoryLabel: catMeta.fullLabel,
      durationDays,
      operator: operatorRaw,
      operateur: operatorRaw,
      amountCdf: isManualRef ? paidAmountCdf : expectedAmountCdf,
      montant: isManualRef ? paidAmountCdf : expectedAmountCdf,
      expectedAmountCdf,
      paidAmountCdf,
      payerPhone: canonicalPayerPhone,
      telephonePaiement: canonicalPayerPhone,
      telephoneInscription,
      recipientPhone: recipientPhoneInput,
      recipientName: recipientNameInput,
      currency,
      paidAmount: isManualRef ? paidAmountCdf : expectedAmountCdf,
      transactionRef: normRef,
      referenceTransaction: normRef,
      proofImageName,
      proofDataUrl: proofDataUrl || undefined,
      captureUrl: proofDataUrl || undefined,
      proofHash: finalProofHash,
      proofFileModifiedAt: Number.isFinite(proofFileModifiedAt) ? proofFileModifiedAt : undefined,
      verificationStatus: 'CORRECT',
      verificationCheckSummary: verificationSummary,
      status: 'En attente' as const,
      statut: 'en_attente',
      receiptCode: `NAYO-REC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: submittedAtIso,
      dateSoumission: submittedAtIso,
      submissionMode: isManualRef ? 'MANUAL_REF' : 'SCREENSHOT',
    };

    provider.subscriptionRejectionReason = undefined;
    provider.subscriptionCategory = categoryCode;
    if (provider.subscriptionStatus !== 'ACTIF') {
      provider.subscriptionStatus = 'EN ATTENTE';
    }
    db.payments.unshift(payment);
    syncLinkedClientExpertRecords(db, { userId: user.id, providerId: provider.id, forceSubscriptionFromProvider: true });
    saveDatabase();
    triggerAutomaticBackup('AUTO_PAIEMENT');
    res.status(201).json({
      payment,
      provider,
      message: isManualRef
        ? 'Référence enregistrée — En attente de validation Admin'
        : 'MONTANT CORRECT - En attente de validation Admin',
    });
  });

  app.post('/api/provider/ads', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil introuvable.' });
      return;
    }

    const title = sanitizeText(req.body?.title, 120);
    const description = sanitizeText(req.body?.description, 260);
    const rawDays = Number(req.body?.durationDays);
    const durationDays: AdPlanDays = rawDays === 30 ? 30 : rawDays === 1 ? 1 : 7;
    const amountCdf = AD_PRICING[durationDays];
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    const currency: CurrencyCode = currencyRaw === 'USD' ? 'USD' : currencyRaw === 'EUR' ? 'EUR' : 'CDF';
    const validOps = getOperatorsForCurrency(currency);
    const operatorRaw = sanitizeText(req.body?.operator, 40) as PaymentOperator;
    if (!validOps.includes(operatorRaw)) {
      res.status(400).json({
        error:
          currency === 'EUR'
            ? 'Pour les paiements en €, choisissez Transfert Bancaire, Western Union ou MoneyGram.'
            : 'Pour les paiements en CDF ou $, choisissez Orange Money, Airtel Money ou M-Pesa.',
      });
      return;
    }
    const transactionRef = sanitizeText(req.body?.transactionRef, 80);
    if (!title || !description || transactionRef.length < 4) {
      res.status(400).json({ error: 'Titre de la pub, description courte et numéro de transaction requis.' });
      return;
    }

    const paidAmount = convertFromCdf(amountCdf, currency, db.exchangeRates);
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const proofDataUrl = isSafeAttachmentDataUrl(req.body?.proofDataUrl);
    const proofImageName = sanitizeText(req.body?.proofImageName, 120) || undefined;
    const visualKey = sanitizeText(req.body?.visualKey, 40) || provider.avatarKey || 'entreprise';
    const targetBlock =
      provider.accountCategory === 'VENDEUR'
        ? 'market'
        : provider.accountCategory === 'ENTREPRISE'
          ? 'companies'
          : 'experts';

    const ad: BillboardAd = {
      id: `ad-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId: provider.id,
      providerName: provider.name,
      accountCategory: provider.accountCategory,
      providerProvince: provider.province || 'Kinshasa',
      providerCommune: provider.commune,
      providerRating: provider.rating,
      title,
      description,
      photoDataUrl,
      mediaType: 'PHOTO',
      position: 'HAUT',
      isFounderAd: false,
      linkedUserId: user?.id,
      linkedClientMatricule: provider.matricule,
      linkedProfession: provider.profession,
      priceLabel: provider.priceLabel,
      visualKey,
      durationDays,
      amountCdf,
      currency,
      paidAmount,
      operator: operatorRaw,
      transactionRef,
      proofImageName,
      proofDataUrl,
      status: 'EN ATTENTE',
      startAt: null,
      endAt: null,
      targetBlock,
      likedBy: [],
      likesCount: 0,
      comments: [],
      createdAt: new Date().toISOString(),
    };

    db.billboardAds.unshift(ad);
    saveDatabase();
    res.status(201).json({
      ad,
      message: 'Votre demande de publicité est en attente de validation. Contact : contact@nayopro.pro',
    });
  });

  // ========================
  // PANNEAU PUBLICITAIRE INTERACTIF (J'AIME / COMMENTAIRES / RÉPONSES / TRAÇABILITÉ)
  // ========================
  app.post('/api/ads/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    if (!Array.isArray(ad.likedBy)) ad.likedBy = [];
    const existingIdx = ad.likedBy.findIndex((l) => l.userId === user.id);
    let liked = false;
    if (existingIdx >= 0) {
      ad.likedBy.splice(existingIdx, 1);
      liked = false;
    } else {
      ad.likedBy.unshift({
        userId: user.id,
        userName: user.name,
        userMatricule: user.matricule || 'NAYO-CL-0000',
        likedAt: new Date().toISOString(),
      });
      liked = true;
      recordTraceability({
        category: 'PUB',
        actorUserId: user.id,
        actorName: user.name,
        actorMatricule: user.matricule,
        actorPhone: user.phone,
        targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
        targetMatricule: ad.linkedClientMatricule || 'NAYO-PUB',
        province: user.province,
        commune: user.commune,
        summary: `${user.name} (${user.matricule || 'Client'}) a aimé la publicité "${ad.title}".`,
        refCode: ad.id,
      });
    }
    ad.likesCount = ad.likedBy.length;
    saveDatabase();
    const resolved = resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad;
    res.json({ ad: resolved, liked });
  });

  app.post('/api/ads/:id/comment', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 500);
    if (!text) {
      res.status(400).json({ error: 'Écris ton commentaire avant d’envoyer.' });
      return;
    }
    if (!Array.isArray(ad.comments)) ad.comments = [];
    const comment: AdComment = {
      id: `adc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: user.id,
      authorName: user.name,
      authorMatricule: user.matricule || (user.role === 'ADMIN' ? 'ADMIN-NAYO' : 'NAYO-CL-0000'),
      authorAvatarDataUrl: user.avatarDataUrl,
      text,
      pinned: false,
      replies: [],
      createdAt: new Date().toISOString(),
    };
    ad.comments.push(comment);
    recordTraceability({
      category: 'PUB',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
      targetMatricule: ad.linkedClientMatricule || 'NAYO-PUB',
      province: user.province,
      commune: user.commune,
      summary: `Commentaire sur publicité "${ad.title}" : ${text.slice(0, 120)}`,
      refCode: ad.id,
    });
    saveDatabase();
    const resolved = resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad;
    res.status(201).json({ ad: resolved, comment });
  });

  app.post('/api/ads/:id/comments/:commentId/reply', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad || !Array.isArray(ad.comments)) {
      res.status(404).json({ error: 'Publicité ou commentaire introuvable.' });
      return;
    }
    const comment = ad.comments.find((c) => c.id === req.params.commentId);
    if (!comment) {
      res.status(404).json({ error: 'Commentaire introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 400);
    if (!text) {
      res.status(400).json({ error: 'Écris ta réponse avant d’envoyer.' });
      return;
    }
    if (!Array.isArray(comment.replies)) comment.replies = [];
    const isAdmin = user.role === 'ADMIN';
    const isAdOwner = Boolean(
      (ad.linkedUserId && ad.linkedUserId === user.id) ||
        (ad.providerId && user.providerId && ad.providerId === user.providerId)
    );
    const reply: AdCommentReply = {
      id: `adr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: user.id,
      authorName: isAdmin ? 'Administrateur NAYOpro' : user.name,
      authorMatricule: isAdmin ? 'ADMIN-NAYO' : user.matricule || 'NAYO-CL-0000',
      authorAvatarDataUrl: user.avatarDataUrl,
      isAdmin,
      isAdOwner,
      text,
      createdAt: new Date().toISOString(),
    };
    comment.replies.push(reply);
    recordTraceability({
      category: 'PUB',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
      summary: `Réponse à un commentaire sur "${ad.title}" : ${text.slice(0, 120)}`,
      refCode: ad.id,
    });
    saveDatabase();
    const resolved = resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad;
    res.status(201).json({ ad: resolved, reply });
  });

  const adViewCache = new Map<string, number>();
  const adActionCache = new Map<string, number>();

  const isRealVideoUrl = (val: unknown): boolean => {
    if (typeof val !== 'string') return false;
    const t = val.trim();
    if (!t) return false;
    return /^data:video\//i.test(t) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(t) || /\/video\/upload\//i.test(t);
  };

  async function hydrateAdFromFirestoreIfMissing(db: ReturnType<typeof getDb>, adId: string, snap?: Record<string, unknown>): Promise<BillboardAd | null> {
    const DEMO_AD_IDS = new Set(['ad-patio-restaurant', 'ad-1', 'ad-2', 'ad-pending-1', 'ad-expired-1', 'test-pub-proof-695231']);
    if (!adId || DEMO_AD_IDS.has(adId) || adId.startsWith('test-pub-proof')) return null;
    if (Array.isArray(db.deletedBillboardAdIds) && db.deletedBillboardAdIds.includes(adId)) return null;
    const existing = db.billboardAds.find((a) => a.id === adId);
    if (existing) return existing;

    type FsValue = {
      stringValue?: string;
      integerValue?: string;
      doubleValue?: number;
      booleanValue?: boolean;
      timestampValue?: string;
      arrayValue?: { values?: FsValue[] };
      mapValue?: { fields?: Record<string, FsValue> };
    };
    const fsStr = (f: Record<string, FsValue> | undefined, ...keys: string[]): string => {
      if (!f) return '';
      for (const k of keys) {
        const v = f[k]?.stringValue;
        if (typeof v === 'string' && v.trim()) return v.trim();
      }
      return '';
    };
    const fsNum = (f: Record<string, FsValue> | undefined, ...keys: string[]): number => {
      if (!f) return 0;
      for (const k of keys) {
        const entry = f[k];
        if (!entry) continue;
        const n = Number(entry.integerValue ?? entry.doubleValue ?? NaN);
        if (Number.isFinite(n) && n >= 0) return n;
      }
      return 0;
    };
    const fsIsoDate = (f: Record<string, FsValue> | undefined, ...keys: string[]): string => {
      if (!f) return '';
      for (const k of keys) {
        const entry = f[k];
        if (!entry) continue;
        const raw = entry.timestampValue || entry.stringValue || '';
        if (raw && !Number.isNaN(Date.parse(raw))) return new Date(raw).toISOString();
      }
      return '';
    };
    const fsStrArray = (f: Record<string, FsValue> | undefined, key: string): string[] => {
      const vals = f?.[key]?.arrayValue?.values;
      if (!Array.isArray(vals)) return [];
      return vals.map((v) => (typeof v?.stringValue === 'string' ? v.stringValue.trim() : '')).filter(Boolean);
    };
    const fsMediaItems = (f: Record<string, FsValue> | undefined): NonNullable<BillboardAd['mediaItems']> => {
      const vals = f?.mediaItems?.arrayValue?.values;
      if (!Array.isArray(vals)) return [];
      const out: NonNullable<BillboardAd['mediaItems']> = [];
      for (let i = 0; i < vals.length; i += 1) {
        const mf = vals[i]?.mapValue?.fields;
        if (!mf) continue;
        const mUrl = fsStr(mf, 'mediaUrl', 'dataUrl');
        if (!mUrl) continue;
        const rawType = fsStr(mf, 'type').toUpperCase();
        const type: 'PHOTO' | 'VIDEO' = rawType === 'VIDEO' || isRealVideoUrl(mUrl) ? 'VIDEO' : 'PHOTO';
        const dur = fsNum(mf, 'durationSec');
        out.push({
          id: fsStr(mf, 'id') || `${adId}-m-${i}`,
          type,
          mediaUrl: mUrl,
          dataUrl: fsStr(mf, 'dataUrl', 'mediaUrl') || mUrl,
          ...(dur > 0 ? { durationSec: dur } : {}),
        });
      }
      return out;
    };

    const fbCfg = readServerFirebaseConfig();
    let title = sanitizeText(snap?.title || snap?.titre, 160);
    let providerName = sanitizeText(snap?.providerName || snap?.nom_compte || snap?.nom_societe, 160);
    let description = sanitizeText(snap?.description, 600);
    let whatsappLink = sanitizeText(snap?.whatsappLink || snap?.numeroWhatsapp || snap?.numero_whatsapp, 120);
    let imageUrl = sanitizeText(snap?.imageUrl || snap?.photoDataUrl, 2048);
    let imageUrls: string[] = Array.isArray(snap?.imageUrls)
      ? (snap.imageUrls as unknown[]).map((u) => sanitizeText(u, 2048)).filter(Boolean).slice(0, 5)
      : [];
    let videoUrl = sanitizeText(snap?.videoUrl || snap?.videoDataUrl, 2048);
    let videoDataUrl = sanitizeText(snap?.videoDataUrl || snap?.videoUrl, 2048);
    let mediaUrl = sanitizeText(snap?.mediaUrl || snap?.media_url, 2048);
    let mediaTypeRaw = sanitizeText(snap?.mediaType || snap?.type_media, 20).toUpperCase();
    let mediaItems: NonNullable<BillboardAd['mediaItems']> = Array.isArray(snap?.mediaItems)
      ? (snap.mediaItems as Array<Record<string, unknown>>)
          .map((m, idx) => {
            const u = sanitizeText(m?.mediaUrl || m?.dataUrl, 2048);
            if (!u) return null;
            const t: 'PHOTO' | 'VIDEO' =
              String(m?.type || '').toUpperCase() === 'VIDEO' || isRealVideoUrl(u) ? 'VIDEO' : 'PHOTO';
            const dur = Number(m?.durationSec);
            return {
              id: sanitizeText(m?.id, 128) || `${adId}-snap-m-${idx}`,
              type: t,
              mediaUrl: u,
              dataUrl: sanitizeText(m?.dataUrl || m?.mediaUrl, 2048) || u,
              ...(Number.isFinite(dur) && dur > 0 ? { durationSec: dur } : {}),
            };
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
      : [];
    let createdAtIso =
      typeof snap?.createdAt === 'string' && !Number.isNaN(Date.parse(snap.createdAt))
        ? new Date(snap.createdAt).toISOString()
        : '';
    let startAtIso =
      typeof snap?.startAt === 'string' && !Number.isNaN(Date.parse(snap.startAt))
        ? new Date(snap.startAt).toISOString()
        : '';
    let endAtIso =
      typeof snap?.endAt === 'string' && !Number.isNaN(Date.parse(snap.endAt))
        ? new Date(snap.endAt).toISOString()
        : '';
    let providerProvince = sanitizeText(snap?.providerProvince, 80) || 'Kinshasa';
    let providerCommune = sanitizeText(snap?.providerCommune, 80) || 'Gombe';
    let fsViews = Number(snap?.vues_totales || snap?.vues || 0) || 0;
    let fsClicks = Number(snap?.actions_click || snap?.clics_voir || 0) || 0;
    let fsWhatsappClicks = Number(snap?.actions_whatsapp || snap?.clics_whatsapp || 0) || 0;
    let foundInFirestore = false;

    if (fbCfg && /^[a-zA-Z0-9_-]{1,128}$/.test(adId)) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      try {
        const resFs = await fetch(
          `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(fbCfg.projectId)}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/publicites/${encodeURIComponent(adId)}?key=${encodeURIComponent(fbCfg.apiKey)}`,
          { signal: controller.signal }
        );
        if (resFs.ok) {
          const docJson = (await resFs.json()) as { fields?: Record<string, FsValue>; createTime?: string };
          const f = docJson?.fields;
          if (f) {
            foundInFirestore = true;
            title = fsStr(f, 'title', 'titre') || title || 'Publicité NAYOpro';
            providerName = fsStr(f, 'providerName', 'nom_compte', 'nom_societe') || providerName || 'Partenaire NAYOpro';
            description = fsStr(f, 'description') || description;
            whatsappLink = fsStr(f, 'whatsappLink', 'numero_whatsapp', 'telephone') || whatsappLink;
            providerProvince = fsStr(f, 'providerProvince') || providerProvince;
            providerCommune = fsStr(f, 'providerCommune') || providerCommune;

            const fsVideoUrl = fsStr(f, 'videoUrl', 'videoDataUrl');
            const fsImageUrl = fsStr(f, 'imageUrl', 'photoDataUrl');
            const fsMediaUrl = fsStr(f, 'mediaUrl', 'media_url');
            const fsImgs = fsStrArray(f, 'imageUrls');
            const fsItems = fsMediaItems(f);
            const fsMediaType = fsStr(f, 'mediaType', 'type_media').toUpperCase();

            if (fsItems.length > 0) mediaItems = fsItems;
            if (fsVideoUrl) {
              videoUrl = fsVideoUrl;
              videoDataUrl = fsStr(f, 'videoDataUrl') || fsVideoUrl;
            }
            if (fsImageUrl) imageUrl = fsImageUrl;
            if (fsImgs.length > 0) imageUrls = fsImgs;
            if (fsMediaUrl) mediaUrl = fsMediaUrl;
            if (fsMediaType) mediaTypeRaw = fsMediaType;

            const fsCreated =
              fsIsoDate(f, 'createdAt', 'date_creation', 'date', 'datePublication', 'startAt') ||
              (docJson.createTime && !Number.isNaN(Date.parse(docJson.createTime))
                ? new Date(docJson.createTime).toISOString()
                : '');
            if (fsCreated) createdAtIso = fsCreated;
            const fsStart = fsIsoDate(f, 'startAt', 'datePublication', 'createdAt');
            if (fsStart) startAtIso = fsStart;
            const fsEnd = fsIsoDate(f, 'endAt', 'dateExpiration');
            if (fsEnd) endAtIso = fsEnd;

            fsViews = Math.max(fsViews, fsNum(f, 'vues_totales', 'vues'));
            fsClicks = Math.max(fsClicks, fsNum(f, 'actions_click', 'clics_voir'));
            fsWhatsappClicks = Math.max(fsWhatsappClicks, fsNum(f, 'actions_whatsapp', 'clics_whatsapp'));
          }
        }
      } catch {
        // fallback below if snapshot valid
      } finally {
        clearTimeout(timeout);
      }
    }

    if (!foundInFirestore && !title) {
      return null;
    }

    const itemVideoUrl = mediaItems.find((m) => m.type === 'VIDEO' || isRealVideoUrl(m.mediaUrl || m.dataUrl));
    const resolvedVideoUrl =
      (isRealVideoUrl(videoUrl) ? videoUrl : '') ||
      (isRealVideoUrl(videoDataUrl) ? videoDataUrl : '') ||
      (itemVideoUrl ? itemVideoUrl.mediaUrl || itemVideoUrl.dataUrl : '') ||
      (isRealVideoUrl(mediaUrl) ? mediaUrl : '');
    const resolvedMediaType: 'PHOTO' | 'VIDEO' =
      resolvedVideoUrl || mediaTypeRaw === 'VIDEO' ? 'VIDEO' : 'PHOTO';
    const resolvedImageUrl = imageUrl || imageUrls[0] || (!isRealVideoUrl(mediaUrl) ? mediaUrl : '') || '/icon-512.png';
    const resolvedPrimaryMediaUrl = resolvedVideoUrl || mediaUrl || resolvedImageUrl;

    if (resolvedVideoUrl && !mediaItems.some((m) => m.type === 'VIDEO' || isRealVideoUrl(m.mediaUrl || m.dataUrl))) {
      mediaItems = [
        {
          id: `${adId}-video-0`,
          type: 'VIDEO',
          mediaUrl: resolvedVideoUrl,
          dataUrl: resolvedVideoUrl,
        },
        ...mediaItems,
      ];
    }

    const nowIso = new Date().toISOString();
    const finalCreatedAt = createdAtIso || startAtIso || nowIso;
    const finalStartAt = startAtIso || finalCreatedAt;
    const finalEndAt = endAtIso || new Date(Date.parse(finalStartAt) + 30 * 86400000).toISOString();

    const hydrated: BillboardAd = {
      id: adId,
      providerId: sanitizeText(snap?.providerId, 128) || 'firestore-sync',
      providerName: providerName || 'Partenaire NAYOpro',
      nomSociete: providerName || 'Partenaire NAYOpro',
      nomCompte: providerName || 'Partenaire NAYOpro',
      accountCategory: 'EXPERT',
      providerProvince,
      providerCommune,
      providerRating: Number(snap?.providerRating) || 5,
      title: title || 'Publicité NAYOpro',
      description,
      mediaUrl: resolvedPrimaryMediaUrl || undefined,
      imageUrl: resolvedImageUrl,
      photoDataUrl: resolvedImageUrl,
      ...(imageUrls.length > 0 ? { imageUrls } : {}),
      ...(resolvedVideoUrl ? { videoUrl: resolvedVideoUrl, videoDataUrl: videoDataUrl || resolvedVideoUrl } : {}),
      ...(mediaItems.length > 0 ? { mediaItems } : {}),
      mediaType: resolvedMediaType,
      position: 'HAUT',
      isFounderAd: Boolean(snap?.isFounderAd),
      hasContact: Boolean(whatsappLink),
      ...(whatsappLink ? { whatsappLink, numeroWhatsapp: whatsappLink } : {}),
      visualKey: sanitizeText(snap?.visualKey, 120) || 'batiment',
      durationDays: ((): 1 | 7 | 30 => {
        const d = Number(snap?.durationDays);
        return d === 1 || d === 7 || d === 30 ? d : 30;
      })(),
      amountCdf: Number(snap?.amountCdf) || 0,
      operator: 'M-Pesa',
      transactionRef: sanitizeText(snap?.transactionRef, 80) || `FS-${adId.slice(0, 12)}`,
      status: 'ACTIVE',
      statut: 'actif',
      startAt: finalStartAt,
      endAt: finalEndAt,
      startDate: finalStartAt.slice(0, 10),
      endDate: finalEndAt.slice(0, 10),
      targetBlock: 'experts',
      vues: fsViews,
      vues_totales: fsViews,
      actions_click: fsClicks,
      actions_whatsapp: fsWhatsappClicks,
      createdAt: finalCreatedAt,
    };
    db.billboardAds.unshift(hydrated);
    return hydrated;
  }

  app.post('/api/ads/:id/track', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const adId = sanitizeText(req.params.id, 128);
    const adSnap = req.body?.adSnapshot && typeof req.body.adSnapshot === 'object' ? (req.body.adSnapshot as Record<string, unknown>) : undefined;
    const ad = db.billboardAds.find((a) => a.id === adId) || (await hydrateAdFromFirestoreIfMissing(db, adId, adSnap));
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const prefetch = req.headers['sec-purpose'] || req.headers['purpose'];
    if (prefetch) {
      const cur = Math.max(Number(ad.vues) || 0, Number(ad.vues_totales) || 0);
      res.json({ ok: true, vues: cur, vues_totales: cur });
      return;
    }

    const actionRaw = sanitizeText(req.body?.action, 30).toUpperCase();
    const VALID_ACTIONS = ['VIEW', 'CLICK', 'VIEW_PROFILE', 'WHATSAPP', 'CALL', 'MESSAGE'];
    if (!VALID_ACTIONS.includes(actionRaw)) {
      res.status(400).json({ error: 'Action publicitaire invalide.' });
      return;
    }

    const visitorKey = getClientFingerprint(req, req.authUser?.id);
    const now = Date.now();

    if (actionRaw === 'VIEW') {
      const cacheKey = `${ad.id}_${visitorKey}`;
      const lastSeen = adViewCache.get(cacheKey) || 0;
      if (now - lastSeen < 1500) {
        const cur = Math.max(Number(ad.vues) || 0, Number(ad.vues_totales) || 0);
        res.json({ ok: true, vues: cur, vues_totales: cur });
        return;
      }
      adViewCache.set(cacheKey, now);
      if (adViewCache.size > 5000) {
        const oldestKey = adViewCache.keys().next().value;
        if (oldestKey) adViewCache.delete(oldestKey);
      }

      const nextViews = Math.max(Number(ad.vues) || 0, Number(ad.vues_totales) || 0) + 1;
      ad.vues = nextViews;
      ad.vues_totales = nextViews;
      saveDatabase();
      res.json({ ok: true, vues: nextViews, vues_totales: nextViews });
      return;
    }

    const actionCacheKey = `${ad.id}_${actionRaw}_${visitorKey}`;
    const lastActionTime = adActionCache.get(actionCacheKey) || 0;
    if (now - lastActionTime < 3000) {
      res.json({ ok: true });
      return;
    }
    adActionCache.set(actionCacheKey, now);
    if (adActionCache.size > 5000) {
      const oldestKey = adActionCache.keys().next().value;
      if (oldestKey) adActionCache.delete(oldestKey);
    }

    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const actionLabel =
      actionRaw === 'WHATSAPP'
        ? 'Clic WhatsApp sur publicité'
        : actionRaw === 'CALL'
          ? 'Clic Appel Normal sur publicité'
          : actionRaw === 'CLICK'
            ? 'Clic lien externe sur publicité'
            : actionRaw === 'MESSAGE'
              ? 'Message sur publicité'
              : 'Ouverture profil client depuis publicité';

    recordTraceability({
      category: 'PUB',
      actorUserId: user?.id,
      actorName: user?.name || 'Visiteur NAYOpro',
      actorMatricule: user?.matricule || 'VISITEUR',
      actorPhone: user?.phone,
      targetName: ad.isFounderAd ? 'NAYOpro' : ad.providerName,
      targetMatricule: ad.linkedClientMatricule || 'NAYO-PUB',
      province: user?.province || ad.providerProvince,
      commune: user?.commune || ad.providerCommune,
      summary: `${actionLabel} "${ad.title}".`,
      refCode: ad.id,
    });
    saveDatabase();
    res.json({ ok: true });
  });

  function upsertMissingBillboardAdFromBody(db: ReturnType<typeof getDb>, id: string, rawBody: Record<string, any>): BillboardAd | null {
    const safeId = sanitizeText(id, 128);
    if (!safeId) return null;
    if (Array.isArray(db.deletedBillboardAdIds) && db.deletedBillboardAdIds.includes(safeId)) {
      return null;
    }
    const snap = (rawBody?.adSnapshot && typeof rawBody.adSnapshot === 'object' ? rawBody.adSnapshot : rawBody) || {};
    const nowIso = new Date().toISOString();
    const existing = db.billboardAds.find((a) => a.id === safeId);
    if (existing) return existing;
    const DEFAULT_NAYO_AD_IMAGE = '/icon-512.png';
    const rawMediaItems = parseAdMediaList(
      snap.mediaItems,
      typeof snap.photoDataUrl === 'string' ? snap.photoDataUrl : typeof snap.imageUrl === 'string' ? snap.imageUrl : undefined,
      typeof snap.videoDataUrl === 'string' ? snap.videoDataUrl : typeof snap.videoUrl === 'string' ? snap.videoUrl : undefined,
      typeof snap.videoDurationSec === 'number' ? snap.videoDurationSec : undefined,
      typeof snap.mediaUrl === 'string' ? snap.mediaUrl : undefined
    );
    const created: BillboardAd = {
      id: safeId,
      adType: snap.adType === 'externe' || snap.type === 'externe' ? 'externe' : 'compte',
      type: snap.type === 'externe' || snap.adType === 'externe' ? 'externe' : 'compte',
      nomSociete: sanitizeText(snap.nomSociete, 140) || undefined,
      providerId: sanitizeText(snap.providerId, 120) || 'admin-founder',
      providerName: sanitizeText(snap.providerName, 140) || sanitizeText(snap.nomSociete, 140) || 'NAYOPRO',
      accountCategory: snap.accountCategory || 'EXPERT',
      providerCommune: sanitizeText(snap.providerCommune, 60) || 'Gombe',
      providerRating: typeof snap.providerRating === 'number' ? snap.providerRating : 5,
      title: sanitizeText(snap.title, 140) || 'Campagne NAYOPRO',
      description: sanitizeText(snap.description, 600) || '',
      lien: normalizeServerClientLink(snap.lien),
      imageUrl: isSafeRemoteMediaUrl(snap.imageUrl) || isSafeAttachmentDataUrl(snap.imageUrl) || DEFAULT_NAYO_AD_IMAGE,
      imageUrls: Array.isArray(snap.imageUrls)
        ? snap.imageUrls
            .map((u: unknown) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
            .filter((u: string | undefined): u is string => Boolean(u))
            .slice(0, 5)
        : undefined,
      videoUrl: isSafeRemoteMediaUrl(snap.videoUrl) || isSafeMediaDataUrl(snap.videoUrl) || undefined,
      mediaUrl: rawMediaItems[0]?.mediaUrl || rawMediaItems[0]?.dataUrl || DEFAULT_NAYO_AD_IMAGE,
      photoDataUrl: rawMediaItems.find((m) => m.type === 'PHOTO')?.mediaUrl || rawMediaItems.find((m) => m.type === 'PHOTO')?.dataUrl,
      videoDataUrl: rawMediaItems.find((m) => m.type === 'VIDEO')?.mediaUrl || rawMediaItems.find((m) => m.type === 'VIDEO')?.dataUrl,
      mediaItems: rawMediaItems.length > 0 ? rawMediaItems : [{ id: `m-${Date.now()}`, type: 'PHOTO', dataUrl: DEFAULT_NAYO_AD_IMAGE, mediaUrl: DEFAULT_NAYO_AD_IMAGE }],
      mediaType: rawMediaItems[0]?.type || (snap.mediaType === 'VIDEO' ? 'VIDEO' : 'PHOTO'),
      position: snap.position === 'MILIEU' || snap.position === 'BAS' ? snap.position : 'HAUT',
      priceLabel: sanitizeText(snap.priceLabel, 80) || undefined,
      isFounderAd: Boolean(snap.isFounderAd),
      whatsappLink: sanitizeText(snap.whatsappLink || snap.numeroWhatsapp, 240) || undefined,
      numeroWhatsapp: sanitizeText(snap.numeroWhatsapp || snap.whatsappLink, 240) || undefined,
      hasContact: Boolean(snap.whatsappLink || snap.numeroWhatsapp),
      targetScope: snap.targetScope === 'PROVINCE' || snap.targetScope === 'COMMUNE' ? snap.targetScope : 'RDC',
      targetProvince: sanitizeText(snap.targetProvince, 60) || undefined,
      targetCommune: sanitizeText(snap.targetCommune, 60) || undefined,
      pinnedTop: Boolean(snap.pinnedTop),
      visualKey: 'batiment',
      durationDays: typeof snap.durationDays === 'number' && snap.durationDays > 0 ? snap.durationDays : 30,
      amountCdf: 0,
      currency: 'CDF',
      paidAmount: 0,
      operator: 'M-Pesa',
      transactionRef: sanitizeText(snap.transactionRef, 80) || 'EXTERNE-DIRECT',
      status: (snap.status as BillboardAd['status']) || 'ACTIVE',
      statut: snap.status && snap.status !== 'ACTIVE' ? 'inactif' : 'actif',
      startAt: typeof snap.startAt === 'string' ? snap.startAt : nowIso,
      endAt: typeof snap.endAt === 'string' ? snap.endAt : new Date(Date.now() + 30 * 86400000).toISOString(),
      targetBlock: 'experts',
      likedBy: [],
      likesCount: 0,
      comments: [],
      createdAt: typeof snap.createdAt === 'string' ? snap.createdAt : nowIso,
    };
    db.billboardAds.unshift(created);
    return created;
  }

  app.post('/api/admin/ads/:id/action', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    let ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      ad = upsertMissingBillboardAdFromBody(db, req.params.id, req.body || {}) || undefined;
    }
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase();
    const now = new Date();
    if (action === 'ACTIVER') {
      ad.status = 'ACTIVE';
      ad.statut = 'actif';
      ad.startAt = ad.startAt || now.toISOString();
      ad.endAt = new Date(now.getTime() + ad.durationDays * 86400000).toISOString();
      addAdminLog(`Activation Pub Panneau (${ad.durationDays}j)`, `${ad.title} — ${ad.providerName}`);
    } else if (action === 'PAUSER') {
      ad.status = 'EN PAUSE';
      ad.statut = 'inactif';
      addAdminLog('Mise en Pause Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'TERMINER') {
      ad.status = 'TERMINÉE';
      ad.statut = 'inactif';
      ad.endAt = now.toISOString();
      addAdminLog('Clôture Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'PROLONGER') {
      const baseMs = ad.endAt && Date.parse(ad.endAt) > now.getTime() ? Date.parse(ad.endAt) : now.getTime();
      if (!ad.startAt) ad.startAt = now.toISOString();
      ad.status = 'ACTIVE';
      ad.statut = 'actif';
      ad.endAt = new Date(baseMs + ad.durationDays * 86400000).toISOString();
      addAdminLog(`Prolongation Pub Panneau (+${ad.durationDays}j)`, `${ad.title} — ${ad.providerName}`);
    } else if (action === 'REFUSER') {
      ad.status = 'REFUSÉE';
      ad.statut = 'inactif';
      addAdminLog('Refus Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'SUSPENDRE') {
      ad.status = 'SUSPENDUE';
      ad.statut = 'inactif';
      addAdminLog('Suspension Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else if (action === 'TOGGLE_PIN') {
      ad.pinnedTop = !ad.pinnedTop;
      addAdminLog(ad.pinnedTop ? 'Mise en Avant Pub Panneau' : 'Retrait Mise en Avant Pub Panneau', `${ad.title} — ${ad.providerName}`);
    } else {
      res.status(400).json({ error: 'Action publicité invalide.' });
      return;
    }
    ad.updatedAt = new Date().toISOString();
    saveDatabase();
    res.json({
      ad: resolveBillboardAds(db, false).find((a) => a.id === ad.id) || ad,
      billboardAds: resolveBillboardAds(db, false),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  function parseAdMediaList(
    rawMedia: unknown,
    fallbackPhoto?: string,
    fallbackVideo?: string,
    fallbackDuration?: number,
    fallbackMediaUrl?: string
  ): AdMediaItem[] {
    const items: AdMediaItem[] = [];
    if (Array.isArray(rawMedia)) {
      for (let i = 0; i < rawMedia.length; i += 1) {
        if (items.length >= 10) break;
        const entry = rawMedia[i] as { id?: unknown; type?: unknown; dataUrl?: unknown; mediaUrl?: unknown; durationSec?: unknown };
        const typeRaw = sanitizeText(entry?.type, 10).toUpperCase() === 'VIDEO' ? 'VIDEO' : 'PHOTO';
        const remoteUrl = isSafeRemoteMediaUrl(entry?.mediaUrl) || isSafeRemoteMediaUrl(entry?.dataUrl);
        if (typeRaw === 'PHOTO') {
          const safe = remoteUrl || isSafeAttachmentDataUrl(entry?.dataUrl);
          if (!safe) continue;
          items.push({
            id: sanitizeText(entry?.id, 40) || `med-p-${Date.now()}-${i}`,
            type: 'PHOTO',
            dataUrl: safe,
            ...(remoteUrl ? { mediaUrl: remoteUrl } : {}),
          });
        } else {
          const safeVid = remoteUrl || isSafeMediaDataUrl(entry?.dataUrl);
          if (!safeVid) continue;
          const dur = Number(entry?.durationSec);
          if (Number.isFinite(dur) && dur > 300) continue;
          items.push({
            id: sanitizeText(entry?.id, 40) || `med-v-${Date.now()}-${i}`,
            type: 'VIDEO',
            dataUrl: safeVid,
            ...(remoteUrl ? { mediaUrl: remoteUrl } : {}),
            durationSec: Number.isFinite(dur) && dur > 0 ? Math.round(dur) : undefined,
          });
        }
      }
    }
    if (items.length === 0) {
      if (fallbackPhoto) {
        items.push({
          id: `med-p-${Date.now()}`,
          type: 'PHOTO',
          dataUrl: fallbackPhoto,
          ...(isSafeRemoteMediaUrl(fallbackPhoto) ? { mediaUrl: fallbackPhoto } : {}),
        });
      }
      if (fallbackVideo) {
        items.push({
          id: `med-v-${Date.now()}`,
          type: 'VIDEO',
          dataUrl: fallbackVideo,
          ...(isSafeRemoteMediaUrl(fallbackVideo) ? { mediaUrl: fallbackVideo } : {}),
          durationSec: fallbackDuration,
        });
      }
      if (!fallbackPhoto && !fallbackVideo && fallbackMediaUrl) {
        const isVid = /\.(mp4|webm|mov)(\?|$)/i.test(fallbackMediaUrl);
        items.push({
          id: `med-${isVid ? 'v' : 'p'}-${Date.now()}`,
          type: isVid ? 'VIDEO' : 'PHOTO',
          dataUrl: fallbackMediaUrl,
          mediaUrl: fallbackMediaUrl,
          ...(isVid && fallbackDuration ? { durationSec: fallbackDuration } : {}),
        });
      }
    }
    return items.slice(0, 10);
  }

  function parseAdEndIso(endDateInput: string, startAtIso: string, durationDays: number): string {
    if (endDateInput) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(endDateInput)) {
        return new Date(`${endDateInput}T23:59:59.999Z`).toISOString();
      }
      const parsed = Date.parse(endDateInput);
      if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
    }
    return new Date(Date.parse(startAtIso) + durationDays * 86400000).toISOString();
  }

  function normalizeServerClientLink(raw: unknown): string | undefined {
    if (typeof raw !== 'string') return undefined;
    const trimmed = raw.trim();
    if (!trimmed || /^(javascript|data|vbscript|file):/i.test(trimmed)) return undefined;
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
    return /^https?:\/\/[^\s<>"']+$/i.test(withProto) ? withProto.slice(0, 2048) : undefined;
  }

  app.post('/api/admin/ads', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const DEFAULT_NAYO_AD_IMAGE = '/icon-512.png';
    const adTypeRaw = sanitizeText(req.body?.adType || req.body?.type, 20).toLowerCase();
    const nomInput = sanitizeText(req.body?.nom || req.body?.nomSociete || req.body?.nom_societe, 140);
    const targetUserId = sanitizeText(req.body?.targetUserId || req.body?.compte_id, 80);
    const isFounderTarget = targetUserId === '__FOUNDER__' || targetUserId === 'admin-founder';
    const isExternalAd =
      adTypeRaw === 'externe' ||
      (!targetUserId && !Boolean(req.body?.isFounderAd));
    const isFounderAd = !isExternalAd && (Boolean(req.body?.isFounderAd) || isFounderTarget);
    const rawTitle = sanitizeText(req.body?.title || req.body?.titre, 120);
    const nomSociete = nomInput || rawTitle || 'Partenaire NAYOpro';
    const description = sanitizeText(req.body?.description, 600);
    const lien = normalizeServerClientLink(req.body?.lien);
    const rawImageUrls: string[] = Array.isArray(req.body?.imageUrls)
      ? (req.body.imageUrls as unknown[])
          .map((u) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
          .filter((u): u is string => Boolean(u))
          .slice(0, 5)
      : [];
    const imageUrlInput =
      rawImageUrls[0] || isSafeRemoteMediaUrl(req.body?.imageUrl) || isSafeAttachmentDataUrl(req.body?.imageUrl);
    const videoUrlInput = isSafeRemoteMediaUrl(req.body?.videoUrl) || isSafeMediaDataUrl(req.body?.videoUrl);
    const audioUrlInput = isSafeRemoteMediaUrl(req.body?.audioUrl) || isSafeMediaDataUrl(req.body?.audioUrl);
    const topMediaUrl =
      isSafeRemoteMediaUrl(req.body?.mediaUrl || req.body?.media_url) || imageUrlInput || videoUrlInput;
    const photoDataUrl =
      imageUrlInput ||
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.photoDataUrl) ||
      DEFAULT_NAYO_AD_IMAGE;
    const imageUrls = rawImageUrls.length > 0 ? rawImageUrls : [photoDataUrl];
    const videoDataUrl =
      videoUrlInput ||
      isSafeRemoteMediaUrl(req.body?.videoDataUrl) ||
      isSafeMediaDataUrl(req.body?.videoDataUrl);
    const rawVideoDuration = Number(req.body?.videoDurationSec);
    const videoDurationSec =
      Number.isFinite(rawVideoDuration) && rawVideoDuration > 0 ? Math.round(rawVideoDuration) : undefined;
    const mediaItems = parseAdMediaList(
      req.body?.mediaItems,
      photoDataUrl,
      videoDataUrl,
      videoDurationSec,
      topMediaUrl || DEFAULT_NAYO_AD_IMAGE
    );
    const firstPhoto =
      imageUrls[0] ||
      mediaItems.find((m) => m.type === 'PHOTO')?.mediaUrl ||
      mediaItems.find((m) => m.type === 'PHOTO')?.dataUrl ||
      photoDataUrl ||
      DEFAULT_NAYO_AD_IMAGE;
    const firstVideo =
      mediaItems.find((m) => m.type === 'VIDEO')?.mediaUrl ||
      mediaItems.find((m) => m.type === 'VIDEO')?.dataUrl ||
      videoDataUrl;
    const primaryMediaUrl =
      (firstVideo && !imageUrlInput && !req.body?.photoDataUrl && rawImageUrls.length === 0 ? firstVideo : '') ||
      mediaItems[0]?.mediaUrl ||
      mediaItems[0]?.dataUrl ||
      topMediaUrl ||
      firstPhoto ||
      DEFAULT_NAYO_AD_IMAGE;
    const mediaTypeRaw = sanitizeText(req.body?.mediaType || req.body?.type_media, 20).toUpperCase();
    const mediaType: AdMediaType =
      mediaTypeRaw === 'VIDEO' || (Boolean(firstVideo) && !imageUrlInput && rawImageUrls.length === 0) || mediaItems[0]?.type === 'VIDEO'
        ? 'VIDEO'
        : 'PHOTO';

    if (mediaType === 'VIDEO' && videoDurationSec && videoDurationSec > 300) {
      res.status(400).json({ error: 'Vidéo trop longue. Photo max 50 Mo • Vidéo max 500 Mo • 5 min max.' });
      return;
    }

    const sonTypeRaw = sanitizeText(req.body?.sonType, 20);
    const sonType: BillboardAd['sonType'] =
      sonTypeRaw === 'voix_boss' ||
      sonTypeRaw === 'musique' ||
      sonTypeRaw === 'chanson' ||
      sonTypeRaw === 'son_pret' ||
      sonTypeRaw === 'vide'
        ? sonTypeRaw
        : audioUrlInput
          ? 'musique'
          : 'vide';
    const sonPretRaw = sanitizeText(req.body?.sonPretLabel, 20);
    const sonPretLabel: BillboardAd['sonPretLabel'] =
      sonPretRaw === 'Promo' || sonPretRaw === 'Urgent' || sonPretRaw === 'Fête' || sonPretRaw === 'Aucun'
        ? sonPretRaw
        : undefined;
    const aExpiration = Boolean(req.body?.aExpiration);
    const dureeNombreRaw = Number(req.body?.dureeNombre);
    const dureeNombre = Number.isFinite(dureeNombreRaw) && dureeNombreRaw > 0 ? Math.round(dureeNombreRaw) : 7;
    const uniteRaw = sanitizeText(req.body?.dureeUnite, 20);
    const dureeUnite: BillboardAd['dureeUnite'] =
      uniteRaw === 'Heures' ||
      uniteRaw === 'Jours' ||
      uniteRaw === 'Semaines' ||
      uniteRaw === 'Mois' ||
      uniteRaw === 'Année'
        ? uniteRaw
        : 'Jours';
    const datePublication = sanitizeText(req.body?.datePublication, 60) || new Date().toISOString();
    const dateExpiration = aExpiration ? sanitizeText(req.body?.dateExpiration, 60) : '';

    const posRaw = sanitizeText(req.body?.position, 20).toUpperCase();
    const position: AdPosition = posRaw === 'MILIEU' ? 'MILIEU' : posRaw === 'BAS' ? 'BAS' : 'HAUT';
    const priceLabel = sanitizeText(req.body?.prix || req.body?.priceLabel, 80) || undefined;
    const numeroWhatsapp = sanitizeText(
      req.body?.telephone || req.body?.téléphone || req.body?.numeroWhatsapp || req.body?.numero_whatsapp || req.body?.whatsappLink,
      240
    );
    const whatsappLink = numeroWhatsapp;
    const scopeRaw = sanitizeText(req.body?.targetScope, 20).toUpperCase();
    const targetScope: BillboardAd['targetScope'] =
      scopeRaw === 'PROVINCE' || scopeRaw === 'COMMUNE' ? scopeRaw : 'RDC';
    const targetProvince = sanitizeText(req.body?.targetProvince, 60) || 'Kinshasa';
    const targetCommune = sanitizeText(req.body?.targetCommune, 60) || '';
    const zoneSecrete = normalizeSecretAdZone(req.body?.zone_secrete || req.body?.zoneSecrete);
    const continentSecret = sanitizeText(req.body?.continent_secret || req.body?.continentSecret, 40) || undefined;
    const paysSecret = sanitizeText(req.body?.pays_secret || req.body?.paysSecret, 60) || undefined;
    const provinceSecrete = sanitizeText(req.body?.province_secrete || req.body?.provinceSecrete, 80) || undefined;
    const villeSecrete = sanitizeText(req.body?.ville_secrete || req.body?.villeSecrete, 80) || undefined;
    const allProvinces = Boolean(req.body?.allProvinces);
    const startDateInput = sanitizeText(req.body?.startDate, 30);
    const endDateInput = sanitizeText(req.body?.endDate, 30);
    const rawDays = Number(req.body?.durationDays);
    const durationDays: AdPlanDays = rawDays === 1 ? 1 : rawDays === 7 ? 7 : 30;
    const pinnedTop = Boolean(req.body?.pinnedTop);
    const blockRaw = sanitizeText(req.body?.targetBlock, 20);
    const targetBlock: BillboardAd['targetBlock'] =
      blockRaw === 'market' || blockRaw === 'experts' || blockRaw === 'companies' || blockRaw === 'jobs'
        ? blockRaw
        : 'experts';

    if (!nomInput && !rawTitle) {
      res.status(400).json({ error: 'Indique au moins le nom ou le titre de la publicité.' });
      return;
    }

    let linkedUser = !isExternalAd && !isFounderAd && targetUserId ? db.users.find((u) => u.id === targetUserId) : undefined;
    let linkedProvider =
      !isExternalAd && !isFounderAd
        ? linkedUser?.providerId
          ? db.providers.find((p) => p.id === linkedUser!.providerId)
          : targetUserId
            ? db.providers.find((p) => p.id === targetUserId || p.userId === targetUserId)
            : undefined
        : undefined;
    if (!linkedUser && linkedProvider) {
      linkedUser = db.users.find((u) => u.id === linkedProvider!.userId);
    }

    const now = new Date();
    const startAtIso = startDateInput ? new Date(startDateInput).toISOString() : now.toISOString();
    const endAtIso = parseAdEndIso(endDateInput, startAtIso, durationDays);
    const initialStatus: BillboardAd['status'] =
      sanitizeText(req.body?.status, 20).toUpperCase() === 'EN PAUSE' ? 'EN PAUSE' : 'ACTIVE';

    const resolvedProviderName = isExternalAd
      ? nomSociete
      : isFounderAd
        ? db.siteSettings?.siteName || 'NAYOpro'
        : linkedProvider?.name || linkedUser?.name || nomSociete;
    const resolvedTitle =
      rawTitle || (isExternalAd ? nomSociete : isFounderAd ? 'Annonce Officielle NAYOpro' : `Publicité ${resolvedProviderName}`);
    const resolvedContact = isExternalAd
      ? numeroWhatsapp || undefined
      : numeroWhatsapp || (isFounderAd ? db.siteSettings?.supportWhatsapp : undefined);

    // Anti-doublon 2 minutes : même titre + même numéro de téléphone dans les 120 dernières secondes
    const normTitle = resolvedTitle.trim().toLowerCase();
    const normPhone = (numeroWhatsapp || '').replace(/[^\d+]/g, '');
    const twoMinutesAgoMs = now.getTime() - 120_000;
    const existingDuplicate = (db.billboardAds || []).find((existing) => {
      const existingTime = Date.parse(existing.dateCreation || existing.createdAt || '') || 0;
      if (existingTime < twoMinutesAgoMs) return false;
      const exTitle = (existing.title || '').trim().toLowerCase();
      const exPhone = (existing.numeroWhatsapp || existing.whatsappLink || '').replace(/[^\d+]/g, '');
      return exTitle === normTitle && exPhone === normPhone;
    });
    if (existingDuplicate) {
      const resolvedList = resolveBillboardAds(db, false);
      res.status(200).json({
        ad: resolvedList.find((a) => a.id === existingDuplicate.id) || existingDuplicate,
        billboardAds: resolvedList,
        stats: computePlatformStats(),
        logs: db.adminLogs,
        duplicate: true,
      });
      return;
    }

    const ad: BillboardAd = {
      id: `ad-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      adType: isExternalAd ? 'externe' : 'compte',
      type: isExternalAd ? 'externe' : 'compte',
      nomSociete: isExternalAd ? nomSociete : undefined,
      numeroWhatsapp: numeroWhatsapp || '',
      compteId: isExternalAd ? undefined : isFounderAd ? 'admin-founder' : linkedProvider?.id || linkedUser?.id,
      nomCompte: isExternalAd ? undefined : resolvedProviderName,
      dateCreation: now.toISOString(),
      statut: initialStatus === 'ACTIVE' ? 'actif' : 'inactif',
      providerId: isExternalAd ? 'externe-direct' : isFounderAd ? 'admin-founder' : linkedProvider?.id || linkedUser?.id || 'client-linked',
      providerName: resolvedProviderName,
      accountCategory: isExternalAd ? 'ENTREPRISE' : linkedProvider?.accountCategory || 'EXPERT',
      providerProvince: isExternalAd || isFounderAd ? targetProvince : linkedProvider?.province || linkedUser?.province || targetProvince,
      providerCommune: isExternalAd || isFounderAd ? targetCommune || targetProvince : linkedProvider?.commune || linkedUser?.commune || 'Gombe',
      providerRating: isExternalAd || isFounderAd ? 5 : linkedProvider?.rating ?? 5,
      title: resolvedTitle,
      description: description || '',
      lien,
      imageUrl: firstPhoto,
      imageUrls,
      videoUrl: firstVideo || undefined,
      audioUrl: audioUrlInput || undefined,
      sonType,
      sonPretLabel,
      aExpiration,
      dureeNombre,
      dureeUnite,
      datePublication,
      dateExpiration,
      mediaUrl: primaryMediaUrl,
      photoDataUrl: firstPhoto,
      videoDataUrl: firstVideo,
      mediaItems:
        mediaItems.length > 0
          ? mediaItems
          : [{ id: `m-def-${Date.now()}`, type: 'PHOTO', dataUrl: DEFAULT_NAYO_AD_IMAGE, mediaUrl: DEFAULT_NAYO_AD_IMAGE }],
      mediaType,
      videoDurationSec,
      position,
      priceLabel,
      isFounderAd,
      linkedUserId: isExternalAd || isFounderAd ? undefined : linkedUser?.id,
      linkedClientMatricule: isExternalAd || isFounderAd ? undefined : linkedProvider?.matricule || linkedUser?.matricule,
      linkedProfession: isExternalAd || isFounderAd ? undefined : linkedProvider?.profession || 'Membre NAYOpro',
      linkedAvatarDataUrl: isExternalAd || isFounderAd ? undefined : linkedProvider?.avatarDataUrl || linkedUser?.avatarDataUrl,
      linkedDispoNow: isExternalAd || isFounderAd ? false : linkedProvider?.dispoNow ?? false,
      whatsappLink: resolvedContact,
      hasContact: Boolean(resolvedContact),
      targetScope,
      targetProvince,
      targetCommune: targetCommune || undefined,
      zone_secrete: zoneSecrete,
      continent_secret: zoneSecrete === 'CONTINENTAL' ? (continentSecret || inferContinentFromCountry(paysSecret || 'RDC')) : continentSecret,
      pays_secret: paysSecret || (zoneSecrete === 'NATIONAL' || zoneSecrete === 'PROVINCIAL' || zoneSecrete === 'VILLE' ? 'RDC' : undefined),
      province_secrete: zoneSecrete === 'PROVINCIAL' && allProvinces ? 'TOUTES' : (provinceSecrete || (zoneSecrete === 'PROVINCIAL' || zoneSecrete === 'VILLE' ? targetProvince : undefined)),
      ville_secrete: villeSecrete || (zoneSecrete === 'VILLE' ? (targetCommune || 'Gombe') : undefined),
      allProvinces: zoneSecrete === 'PROVINCIAL' ? allProvinces : false,
      pinnedTop,
      visualKey: linkedProvider?.avatarKey || 'batiment',
      durationDays,
      amountCdf: isExternalAd || isFounderAd ? 0 : AD_PRICING[durationDays] || 0,
      currency: 'CDF',
      paidAmount: 0,
      operator: 'M-Pesa',
      transactionRef: isExternalAd
        ? 'EXTERNE-DIRECT'
        : isFounderAd
          ? 'FOUNDER-DIRECT'
          : `CLIENT-${linkedProvider?.matricule || linkedUser?.matricule || 'PUB'}`,
      status: initialStatus,
      startAt: startAtIso,
      endAt: endAtIso,
      startDate: startDateInput || startAtIso.slice(0, 10),
      endDate: endDateInput || endAtIso.slice(0, 10),
      targetBlock,
      likedBy: [],
      likesCount: 0,
      comments: [],
      createdAt: now.toISOString(),
    };
    db.billboardAds.unshift(ad);
    addAdminLog(`Publication Pub (${resolvedProviderName})`, resolvedTitle);
    saveDatabase();
    const resolvedList = resolveBillboardAds(db, false);
    res.status(201).json({
      ad: resolvedList.find((a) => a.id === ad.id) || ad,
      billboardAds: resolvedList,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/ads/:id/comments/:commentId', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad || !Array.isArray(ad.comments)) {
      res.status(404).json({ error: 'Publicité ou commentaire introuvable.' });
      return;
    }
    const idx = ad.comments.findIndex((c) => c.id === req.params.commentId);
    if (idx === -1) {
      res.status(404).json({ error: 'Commentaire introuvable.' });
      return;
    }
    const comment = ad.comments[idx];
    const action = sanitizeText(req.body?.action, 20).toLowerCase();
    const blockAuthor = Boolean(req.body?.blockAuthor);
    if (action === 'delete') {
      ad.comments.splice(idx, 1);
      addAdminLog('Suppression Commentaire Pub', `${comment.authorName} sur "${ad.title}"`);
    } else if (action === 'pin') {
      comment.pinned = true;
      addAdminLog('Épinglage Commentaire Pub', `${comment.authorName} sur "${ad.title}"`);
    } else if (action === 'unpin') {
      comment.pinned = false;
      addAdminLog('Désépinglage Commentaire Pub', `${comment.authorName} sur "${ad.title}"`);
    } else {
      res.status(400).json({ error: 'Action commentaire invalide.' });
      return;
    }
    if (blockAuthor) {
      const author = db.users.find((u) => u.id === comment.authorUserId);
      if (author && author.role !== 'ADMIN') {
        author.suspended = true;
        addAdminLog('Blocage Auteur Commentaire Pub', `${author.name} (${author.matricule || ''})`);
      }
    }
    saveDatabase();
    const resolvedList = resolveBillboardAds(db, false);
    res.json({
      ad: resolvedList.find((a) => a.id === ad.id) || ad,
      billboardAds: resolvedList,
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/ads/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    let ad = db.billboardAds.find((a) => a.id === req.params.id);
    if (!ad) {
      ad = upsertMissingBillboardAdFromBody(db, req.params.id, req.body || {}) || undefined;
    }
    if (!ad) {
      res.status(404).json({ error: 'Publicité introuvable.' });
      return;
    }
    if (typeof req.body?.title === 'string' && sanitizeText(req.body.title, 120).length >= 1) {
      ad.title = sanitizeText(req.body.title, 120);
    }
    if (typeof req.body?.description === 'string') {
      ad.description = sanitizeText(req.body.description, 600);
    }
    if (req.body?.lien !== undefined) {
      ad.lien = normalizeServerClientLink(req.body.lien);
    }
    if (typeof req.body?.pinnedTop === 'boolean') {
      ad.pinnedTop = req.body.pinnedTop;
    }
    if (typeof req.body?.position === 'string') {
      const p = sanitizeText(req.body.position, 20).toUpperCase();
      if (p === 'HAUT' || p === 'MILIEU' || p === 'BAS') ad.position = p;
    }
    if (typeof req.body?.priceLabel === 'string') {
      ad.priceLabel = sanitizeText(req.body.priceLabel, 80) || undefined;
    }
    if (typeof req.body?.whatsappLink === 'string') {
      const nextWa = sanitizeText(req.body.whatsappLink, 240);
      ad.whatsappLink = nextWa || undefined;
      ad.numeroWhatsapp = nextWa;
      ad.hasContact = Boolean(nextWa);
    }
    if (typeof req.body?.targetScope === 'string') {
      const sc = sanitizeText(req.body.targetScope, 20).toUpperCase();
      if (sc === 'RDC' || sc === 'PROVINCE' || sc === 'COMMUNE') ad.targetScope = sc;
    }
    if (typeof req.body?.targetProvince === 'string') ad.targetProvince = sanitizeText(req.body.targetProvince, 60);
    if (typeof req.body?.targetCommune === 'string') ad.targetCommune = sanitizeText(req.body.targetCommune, 60);
    if (req.body?.zone_secrete !== undefined || req.body?.zoneSecrete !== undefined) {
      ad.zone_secrete = normalizeSecretAdZone(req.body?.zone_secrete ?? req.body?.zoneSecrete);
    }
    if (req.body?.continent_secret !== undefined || req.body?.continentSecret !== undefined) {
      ad.continent_secret = sanitizeText(req.body?.continent_secret ?? req.body?.continentSecret, 40) || undefined;
    }
    if (req.body?.pays_secret !== undefined || req.body?.paysSecret !== undefined) {
      ad.pays_secret = sanitizeText(req.body?.pays_secret ?? req.body?.paysSecret, 60) || undefined;
    }
    if (req.body?.province_secrete !== undefined || req.body?.provinceSecrete !== undefined) {
      ad.province_secrete = sanitizeText(req.body?.province_secrete ?? req.body?.provinceSecrete, 80) || undefined;
    }
    if (req.body?.ville_secrete !== undefined || req.body?.villeSecrete !== undefined) {
      ad.ville_secrete = sanitizeText(req.body?.ville_secrete ?? req.body?.villeSecrete, 80) || undefined;
    }
    if (typeof req.body?.allProvinces === 'boolean') {
      ad.allProvinces = req.body.allProvinces;
    }
    if (typeof req.body?.startDate === 'string' && req.body.startDate.trim()) {
      ad.startDate = sanitizeText(req.body.startDate, 30);
      ad.startAt = new Date(ad.startDate).toISOString();
    }
    if (typeof req.body?.endDate === 'string' && req.body.endDate.trim()) {
      ad.endDate = sanitizeText(req.body.endDate, 30);
      ad.endAt = parseAdEndIso(ad.endDate, ad.startAt || new Date().toISOString(), ad.durationDays || 30);
    }
    if (Array.isArray(req.body?.imageUrls)) {
      const nextImgs = (req.body.imageUrls as unknown[])
        .map((u) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
        .filter((u): u is string => Boolean(u))
        .slice(0, 5);
      ad.imageUrls = nextImgs;
      if (nextImgs[0]) {
        ad.imageUrl = nextImgs[0];
        ad.photoDataUrl = nextImgs[0];
      }
    }
    if (req.body?.audioUrl !== undefined) {
      ad.audioUrl = req.body.audioUrl === '' ? undefined : (isSafeRemoteMediaUrl(req.body.audioUrl) || isSafeMediaDataUrl(req.body.audioUrl));
    }
    if (typeof req.body?.sonType === 'string') {
      const st = sanitizeText(req.body.sonType, 20);
      if (st === 'voix_boss' || st === 'musique' || st === 'chanson' || st === 'son_pret' || st === 'vide') {
        ad.sonType = st;
      }
    }
    if (req.body?.sonPretLabel !== undefined) {
      const sp = sanitizeText(req.body.sonPretLabel, 20);
      ad.sonPretLabel = sp === 'Promo' || sp === 'Urgent' || sp === 'Fête' || sp === 'Aucun' ? sp : undefined;
    }
    if (typeof req.body?.aExpiration === 'boolean') {
      ad.aExpiration = req.body.aExpiration;
      if (!ad.aExpiration) {
        ad.dateExpiration = '';
      }
    }
    if (req.body?.dureeNombre !== undefined) {
      const n = Number(req.body.dureeNombre);
      if (Number.isFinite(n) && n > 0) ad.dureeNombre = Math.round(n);
    }
    if (typeof req.body?.dureeUnite === 'string') {
      const u = sanitizeText(req.body.dureeUnite, 20);
      if (u === 'Heures' || u === 'Jours' || u === 'Semaines' || u === 'Mois' || u === 'Année') {
        ad.dureeUnite = u;
      }
    }
    if (req.body?.dateExpiration !== undefined && ad.aExpiration) {
      ad.dateExpiration = sanitizeText(req.body.dateExpiration, 60);
    }
    if (typeof req.body?.status === 'string') {
      const nextStatus = sanitizeText(req.body.status, 30).toUpperCase();
      if (nextStatus === 'ACTIVE' || nextStatus === 'EN ATTENTE' || nextStatus === 'EN PAUSE' || nextStatus === 'EXPIRÉE') {
        ad.status = nextStatus;
        ad.statut = nextStatus === 'ACTIVE' ? 'actif' : 'inactif';
        if (nextStatus === 'ACTIVE' && !ad.publishedAt) {
          ad.publishedAt = new Date().toISOString();
        }
      }
    }
    if (req.body?.videoUrl === '') {
      ad.videoUrl = undefined;
      ad.videoDataUrl = undefined;
    } else if (typeof req.body?.videoUrl === 'string' && req.body.videoUrl.trim()) {
      const safeVidUrl = isSafeRemoteMediaUrl(req.body.videoUrl) || isSafeMediaDataUrl(req.body.videoUrl);
      if (safeVidUrl) {
        ad.videoUrl = safeVidUrl;
        ad.videoDataUrl = safeVidUrl;
      }
    }
    if (Array.isArray(req.body?.mediaItems)) {
      const nextMedia = parseAdMediaList(req.body.mediaItems);
      ad.mediaItems = nextMedia;
      ad.photoDataUrl = nextMedia.find((m) => m.type === 'PHOTO')?.mediaUrl || nextMedia.find((m) => m.type === 'PHOTO')?.dataUrl;
      ad.videoDataUrl = nextMedia.find((m) => m.type === 'VIDEO')?.mediaUrl || nextMedia.find((m) => m.type === 'VIDEO')?.dataUrl;
      ad.mediaUrl = nextMedia[0]?.mediaUrl || nextMedia[0]?.dataUrl || ad.videoDataUrl || ad.photoDataUrl;
      ad.mediaType = nextMedia[0]?.type || 'PHOTO';
    } else {
      if (req.body?.mediaUrl) {
        const safeRemote = isSafeRemoteMediaUrl(req.body.mediaUrl);
        if (safeRemote) ad.mediaUrl = safeRemote;
      }
      if (req.body?.photoDataUrl) {
        const safe = isSafeRemoteMediaUrl(req.body.photoDataUrl) || isSafeAttachmentDataUrl(req.body.photoDataUrl);
        if (safe) ad.photoDataUrl = safe;
      }
      if (req.body?.videoDataUrl) {
        const safeVid = isSafeRemoteMediaUrl(req.body.videoDataUrl) || isSafeMediaDataUrl(req.body.videoDataUrl);
        if (safeVid) ad.videoDataUrl = safeVid;
      }
    }
    ad.updatedAt = new Date().toISOString();
    addAdminLog('Modification Publicité Panneau', ad.title);
    saveDatabase();
    const resolvedList = resolveBillboardAds(db, false);
    res.json({
      ad: resolvedList.find((a) => a.id === ad.id) || ad,
      billboardAds: resolvedList,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  const detectStorageProviderFromUrl = (rawUrl?: string): FileStorageProvider => {
    const val = (rawUrl || '').trim();
    if (/^https:\/\/res\.cloudinary\.com\//i.test(val)) return 'cloudinary';
    if (
      val.startsWith('https://firebasestorage.googleapis.com/') ||
      val.startsWith('https://storage.googleapis.com/') ||
      val.startsWith('gs://') ||
      val.startsWith('admin_private/') ||
      val.startsWith('cms_public/')
    ) {
      return 'firebase_storage';
    }
    if (val.startsWith('/media/')) return 'server_media';
    if (val.startsWith('private://')) return 'server_private';
    return 'inline_data';
  };

  const extractBasenameFromUrlOrTitle = (rawUrl: string | undefined, fallbackName: string): string => {
    if (rawUrl) {
      const clean = rawUrl.split('?')[0];
      const parts = clean.split('/').filter(Boolean);
      const last = parts[parts.length - 1];
      if (last && !last.startsWith('data:')) {
        return decodeURIComponent(last).slice(0, 180);
      }
    }
    return fallbackName.slice(0, 180);
  };

  app.delete('/api/admin/ads/:id', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const targetId = sanitizeText(req.params.id, 128);
    if (!Array.isArray(db.deletedBillboardAdIds)) {
      db.deletedBillboardAdIds = [];
    }
    if (targetId && !db.deletedBillboardAdIds.includes(targetId)) {
      db.deletedBillboardAdIds.push(targetId);
    }
    if (!Array.isArray(db.fileTrash)) db.fileTrash = [];
    const idx = db.billboardAds.findIndex((a) => a.id === targetId);
    let trashedItem: FileTrashRecord | null = null;
    if (idx !== -1) {
      const [removed] = db.billboardAds.splice(idx, 1);
      const candidateUrls = [
        removed.videoUrl,
        removed.videoDataUrl,
        removed.mediaUrl,
        removed.imageUrl,
        removed.photoDataUrl,
        ...(Array.isArray(removed.imageUrls) ? removed.imageUrls : []),
        ...(Array.isArray(removed.mediaItems)
          ? removed.mediaItems.flatMap((m) => [m.mediaUrl, m.dataUrl]).filter(Boolean)
          : []),
      ].filter((v): v is string => typeof v === 'string' && v.trim().length > 0);
      const primaryUrl = candidateUrls[0] || '';
      const nowIso = new Date().toISOString();
      // Règle 22 : aucune suppression physique immédiate — mise en corbeille récupérable
      trashedItem = {
        id: `trash-ad-${removed.id}-${Date.now()}`,
        fileName: extractBasenameFromUrlOrTitle(primaryUrl, `${removed.title || removed.id}.mp4`),
        title: removed.title || `Publicité ${removed.id}`,
        originalSource: 'publicites',
        originalDocId: removed.id,
        storageProvider: detectStorageProviderFromUrl(primaryUrl),
        storagePathOrUrl: primaryUrl || undefined,
        secondaryUrls: Array.from(new Set(candidateUrls)).slice(0, 12),
        mimeType: removed.mediaType === 'VIDEO' ? 'video/mp4' : 'image/jpeg',
        isPrivate: false,
        snapshotPayload: structuredClone(removed) as unknown as Record<string, unknown>,
        status: 'TRASHED',
        reason: 'Publicité déplacée dans la corbeille récupérable (média conservé)',
        trashedAt: nowIso,
        trashedBy: req.authUser?.email || 'Boss Admin',
      };
      db.fileTrash.unshift(trashedItem);
      addAdminLog('Mise en corbeille Publicité Panneau (récupérable)', removed.title);
    } else if (targetId) {
      addAdminLog('Mise en corbeille Publicité Panneau', targetId);
    }
    saveDatabase();
    res.json({
      ok: true,
      deletedId: targetId,
      trashedToCorbeille: true,
      trashedItem,
      billboardAds: resolveBillboardAds(db, false),
      fileTrash: db.fileTrash,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  // GESTION DES PARTENAIRES DE CONFIANCE (BANDEROLE DÉFILANTE + CONTRATS + REMPLACEMENT 1 CLIC)
  app.get('/api/admin/partners', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({
      partners: (db.partners || []).sort((a, b) => a.order - b.order),
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
    });
  });

  app.post('/api/admin/partners', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 80);
    const subtitle = sanitizeText(req.body?.subtitle, 100) || undefined;
    const whatsapp = sanitizeText(req.body?.whatsapp, 40) || undefined;
    const url = sanitizeText(req.body?.url, 200) || undefined;
    const contractStartDate = sanitizeText(req.body?.contractStartDate, 20) || new Date().toISOString().slice(0, 10);
    const contractEndDate = sanitizeText(req.body?.contractEndDate, 20) || undefined;
    const partnerPlanRaw = sanitizeText(req.body?.partnerPlan, 20).toUpperCase();
    const partnerPlan: 'WEEK_50K' | 'MONTH_150K' | 'CUSTOM' | undefined =
      partnerPlanRaw === 'WEEK_50K' || partnerPlanRaw === '1_WEEK'
        ? 'WEEK_50K'
        : partnerPlanRaw === 'MONTH_150K' || partnerPlanRaw === '1_MONTH'
          ? 'MONTH_150K'
          : partnerPlanRaw === 'CUSTOM'
            ? 'CUSTOM'
            : undefined;
    const partnerPriceCdf = Number(req.body?.partnerPriceCdf) > 0 ? Math.round(Number(req.body.partnerPriceCdf)) : undefined;
    const logoDataUrl = isSafeAttachmentDataUrl(req.body?.logoDataUrl);
    if (name.length < 2) {
      res.status(400).json({ error: 'Nom du partenaire requis.' });
      return;
    }
    if (!Array.isArray(db.partners)) db.partners = [];
    const partner: PartnerItem = {
      id: `ptn-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      subtitle,
      whatsapp,
      url,
      logoDataUrl,
      active: true,
      status: 'ACTIF',
      contractStartDate,
      contractEndDate,
      partnerPlan,
      partnerPriceCdf,
      order: db.partners.length + 1,
      createdAt: new Date().toISOString(),
    };
    db.partners.push(partner);
    addAdminLog('Ajout Partenaire de Confiance', name);
    saveDatabase();
    res.status(201).json({
      partner,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/partners/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const partner = (db.partners || []).find((p) => p.id === req.params.id);
    if (!partner) {
      res.status(404).json({ error: 'Partenaire introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 80)) {
      partner.name = sanitizeText(req.body.name, 80);
    }
    if (typeof req.body?.subtitle === 'string') partner.subtitle = sanitizeText(req.body.subtitle, 100) || undefined;
    if (typeof req.body?.whatsapp === 'string') partner.whatsapp = sanitizeText(req.body.whatsapp, 40) || undefined;
    if (typeof req.body?.url === 'string') partner.url = sanitizeText(req.body.url, 200) || undefined;
    if (typeof req.body?.contractStartDate === 'string') partner.contractStartDate = sanitizeText(req.body.contractStartDate, 20) || undefined;
    if (typeof req.body?.contractEndDate === 'string') partner.contractEndDate = sanitizeText(req.body.contractEndDate, 20) || undefined;
    if (typeof req.body?.partnerPlan === 'string') {
      const pp = sanitizeText(req.body.partnerPlan, 20).toUpperCase();
      if (pp === 'WEEK_50K' || pp === '1_WEEK') partner.partnerPlan = 'WEEK_50K';
      else if (pp === 'MONTH_150K' || pp === '1_MONTH') partner.partnerPlan = 'MONTH_150K';
      else if (pp === 'CUSTOM') partner.partnerPlan = 'CUSTOM';
    }
    if (typeof req.body?.partnerPriceCdf === 'number' && req.body.partnerPriceCdf >= 0) {
      partner.partnerPriceCdf = Math.round(req.body.partnerPriceCdf);
    }

    if (typeof req.body?.status === 'string') {
      const s = sanitizeText(req.body.status, 20).toUpperCase();
      if (s === 'ACTIF' || s === 'EN_PAUSE' || s === 'TERMINÉ') {
        partner.status = s;
        partner.active = s === 'ACTIF';
      }
    } else if (typeof req.body?.active === 'boolean') {
      partner.active = req.body.active;
      partner.status = req.body.active ? 'ACTIF' : 'EN_PAUSE';
    }
    if (req.body?.logoDataUrl) {
      const safe = isSafeAttachmentDataUrl(req.body.logoDataUrl);
      if (safe) partner.logoDataUrl = safe;
    }
    addAdminLog(partner.active ? 'Activation / Mise à jour Partenaire' : 'Mise en Pause Partenaire', partner.name);
    saveDatabase();
    res.json({
      partner,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/partners/:id/replace', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const oldPartner = (db.partners || []).find((p) => p.id === req.params.id);
    if (!oldPartner) {
      res.status(404).json({ error: 'Ancien partenaire introuvable.' });
      return;
    }
    const name = sanitizeText(req.body?.name, 80);
    if (name.length < 2) {
      res.status(400).json({ error: 'Nom du nouveau partenaire requis.' });
      return;
    }
    const oldName = oldPartner.name;
    oldPartner.name = name;
    oldPartner.subtitle = sanitizeText(req.body?.subtitle, 100) || undefined;
    oldPartner.whatsapp = sanitizeText(req.body?.whatsapp, 40) || undefined;
    oldPartner.url = sanitizeText(req.body?.url, 200) || undefined;
    oldPartner.contractStartDate = sanitizeText(req.body?.contractStartDate, 20) || new Date().toISOString().slice(0, 10);
    oldPartner.contractEndDate = sanitizeText(req.body?.contractEndDate, 20) || undefined;
    const pp = sanitizeText(req.body?.partnerPlan, 20).toUpperCase();
    if (pp === 'WEEK_50K' || pp === '1_WEEK') oldPartner.partnerPlan = 'WEEK_50K';
    else if (pp === 'MONTH_150K' || pp === '1_MONTH') oldPartner.partnerPlan = 'MONTH_150K';
    else if (pp === 'CUSTOM') oldPartner.partnerPlan = 'CUSTOM';
    if (typeof req.body?.partnerPriceCdf === 'number' && req.body.partnerPriceCdf >= 0) {
      oldPartner.partnerPriceCdf = Math.round(req.body.partnerPriceCdf);
    }
    oldPartner.status = 'ACTIF';
    oldPartner.active = true;
    const newLogo = isSafeAttachmentDataUrl(req.body?.logoDataUrl);
    if (newLogo) oldPartner.logoDataUrl = newLogo;
    else oldPartner.logoDataUrl = undefined;

    addAdminLog('Remplacement Partenaire 1-Clic', `${oldName} -> ${name}`);
    saveDatabase();
    res.json({
      partner: oldPartner,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.delete('/api/admin/partners/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.partners)) db.partners = [];
    const idx = db.partners.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Partenaire introuvable.' });
      return;
    }
    const [removed] = db.partners.splice(idx, 1);
    addAdminLog('Suppression Partenaire', removed.name);
    saveDatabase();
    res.json({
      ok: true,
      partners: db.partners,
      partnerExpiryAlerts: getPartnerExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  // GÉNÉRATEUR D'AFFICHES HAUTE RÉSOLUTION (BIBLIOTHÈQUE ADMIN)
  app.get('/api/admin/posters', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({ posters: db.marketingPosters || [] });
  });

  app.post('/api/admin/posters', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const title = sanitizeText(req.body?.title, 120);
    const subtitle = sanitizeText(req.body?.subtitle, 220);
    const whatsapp = sanitizeText(req.body?.whatsapp, 40) || db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
    const matricule = sanitizeText(req.body?.matricule, 40) || undefined;
    const priceLabel = sanitizeText(req.body?.priceLabel, 60) || undefined;
    const templateRaw = sanitizeText(req.body?.template, 40).toUpperCase();
    const template: PosterTemplate =
      templateRaw === 'PROMO_MATERIAUX' ||
      templateRaw === 'LOCATION_ENGINS' ||
      templateRaw === 'RECRUTEMENT_EMPLOI' ||
      templateRaw === 'NOUVEAU_PARTENAIRE'
        ? templateRaw
        : 'RECHERCHE_EXPERT';
    const formatRaw = sanitizeText(req.body?.format, 20);
    const format: PosterFormat =
      formatRaw === '1080x1920' || formatRaw === '1240x1754' ? formatRaw : '1080x1080';
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const previewDataUrl = isSafeAttachmentDataUrl(req.body?.previewDataUrl);
    if (title.length < 2) {
      res.status(400).json({ error: "Titre de l'affiche requis." });
      return;
    }
    const poster: MarketingPoster = {
      id: `pst-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      template,
      format,
      title,
      subtitle,
      priceLabel,
      whatsapp,
      matricule,
      photoDataUrl,
      previewDataUrl,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.marketingPosters)) db.marketingPosters = [];
    db.marketingPosters.unshift(poster);
    if (db.marketingPosters.length > 60) db.marketingPosters = db.marketingPosters.slice(0, 60);
    addAdminLog('Création Affiche Marketing', `${title} (${format})`);
    saveDatabase();
    res.status(201).json({ poster, posters: db.marketingPosters, logs: db.adminLogs });
  });

  app.delete('/api/admin/posters/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.marketingPosters)) db.marketingPosters = [];
    const idx = db.marketingPosters.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Affiche introuvable.' });
      return;
    }
    const [removed] = db.marketingPosters.splice(idx, 1);
    addAdminLog('Suppression Affiche Marketing', removed.title);
    saveDatabase();
    res.json({ ok: true, posters: db.marketingPosters, logs: db.adminLogs });
  });

  // =========================================================================
  // STARTER AI STUDIO : UPLOAD RESUMABLE CHUNKED & STREAMING PANNEAU PUBLICITAIRE
  // =========================================================================
  const SERVER_DATA_DIR = DATA_DIR;
  const BUNDLED_MEDIA_DIR = path.resolve(process.cwd(), 'data', 'media', 'panneau_publicitaire');
  const MEDIA_UPLOAD_ROOT = path.resolve(SERVER_DATA_DIR, 'media');
  const BILLBOARD_MEDIA_DIR = path.resolve(MEDIA_UPLOAD_ROOT, 'panneau_publicitaire');
  const BILLBOARD_TMP_DIR = path.resolve(MEDIA_UPLOAD_ROOT, '.tmp_uploads');
  try {
    fs.mkdirSync(BILLBOARD_MEDIA_DIR, { recursive: true });
    fs.mkdirSync(BILLBOARD_TMP_DIR, { recursive: true });
  } catch (err) {
    console.warn('Media directory mkdir warning:', err);
  }

  const BILLBOARD_PHOTO_EXT_MIME: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
  };
  const BILLBOARD_VIDEO_EXT_MIME: Record<string, string> = {
    mp4: 'video/mp4',
    mov: 'video/quicktime',
    webm: 'video/webm',
  };
  const BILLBOARD_AUDIO_EXT_MIME: Record<string, string> = {
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg',
    webm: 'audio/webm',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
  };
  const MAX_STARTER_PHOTO_BYTES = 50 * 1024 * 1024;
  const MAX_STARTER_VIDEO_BYTES = 500 * 1024 * 1024;
  const MAX_STARTER_AUDIO_BYTES = 10 * 1024 * 1024;

  interface PendingStarterMediaUpload {
    uploadId: string;
    ownerUserId: string;
    kind: 'PHOTO' | 'VIDEO' | 'AUDIO';
    ext: string;
    mimeType: string;
    finalFileName: string;
    tmpPath: string;
    finalPath: string;
    declaredTotalBytes: number;
    maxBytes: number;
    receivedEnd: number;
    createdAtMs: number;
  }

  const pendingStarterUploads = new Map<string, PendingStarterMediaUpload>();

  const getStarterMetaPath = (uploadId: string): string | null => {
    const safeId = sanitizeText(uploadId, 80);
    if (!safeId || !/^[a-zA-Z0-9-]+$/.test(safeId)) return null;
    const metaPath = path.resolve(BILLBOARD_TMP_DIR, `${safeId}.json`);
    return metaPath.startsWith(BILLBOARD_TMP_DIR + path.sep) ? metaPath : null;
  };

  const savePendingUploadSession = async (sess: PendingStarterMediaUpload): Promise<void> => {
    pendingStarterUploads.set(sess.uploadId, sess);
    const metaPath = getStarterMetaPath(sess.uploadId);
    if (metaPath) {
      await fs.promises.writeFile(metaPath, JSON.stringify(sess), 'utf8').catch(() => {});
    }
  };

  const loadPendingUploadSession = async (uploadId: string): Promise<PendingStarterMediaUpload | null> => {
    const cached = pendingStarterUploads.get(uploadId);
    if (cached) return cached;
    const metaPath = getStarterMetaPath(uploadId);
    if (!metaPath) return null;
    try {
      const raw = await fs.promises.readFile(metaPath, 'utf8');
      const parsed = JSON.parse(raw) as PendingStarterMediaUpload;
      if (
        !parsed ||
        !parsed.uploadId ||
        !parsed.tmpPath?.startsWith(BILLBOARD_TMP_DIR + path.sep) ||
        !parsed.finalPath?.startsWith(BILLBOARD_MEDIA_DIR + path.sep)
      ) {
        return null;
      }
      pendingStarterUploads.set(parsed.uploadId, parsed);
      return parsed;
    } catch {
      return null;
    }
  };

  const deletePendingUploadSession = async (uploadId: string): Promise<void> => {
    pendingStarterUploads.delete(uploadId);
    const metaPath = getStarterMetaPath(uploadId);
    if (metaPath) {
      await fs.promises.unlink(metaPath).catch(() => {});
    }
  };

  const pruneStaleStarterUploads = () => {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const [id, sess] of pendingStarterUploads.entries()) {
      if (sess.createdAtMs < cutoff) {
        void deletePendingUploadSession(id);
        fs.promises.unlink(sess.tmpPath).catch(() => {});
      }
    }
  };

  const handleStarterUploadInit = async (req: AuthenticatedRequest, res: Response) => {
    pruneStaleStarterUploads();
    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'media.jpg';
    const kindRaw = sanitizeText(req.body?.kind, 12).toUpperCase();
    const kind: 'PHOTO' | 'VIDEO' | 'AUDIO' =
      kindRaw === 'VIDEO' ? 'VIDEO' : kindRaw === 'AUDIO' ? 'AUDIO' : 'PHOTO';
    const totalBytes = Number(req.body?.totalBytes);

    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const allowedMap =
      kind === 'VIDEO'
        ? BILLBOARD_VIDEO_EXT_MIME
        : kind === 'AUDIO'
          ? BILLBOARD_AUDIO_EXT_MIME
          : BILLBOARD_PHOTO_EXT_MIME;
    const resolvedMime = allowedMap[ext];
    if (!resolvedMime) {
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? 'Format vidéo non supporté (MP4, MOV, WEBM requis).'
            : kind === 'AUDIO'
              ? 'Format audio non supporté (MP3, WAV, OGG, M4A, WEBM requis).'
              : 'Format photo non supporté (JPG, PNG, WEBP requis).',
      });
      return;
    }

    const maxBytes =
      kind === 'VIDEO'
        ? MAX_STARTER_VIDEO_BYTES
        : kind === 'AUDIO'
          ? MAX_STARTER_AUDIO_BYTES
          : MAX_STARTER_PHOTO_BYTES;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxBytes) {
      res.status(400).json({
        error: `Taille invalide (${Math.round((Number(totalBytes) || 0) / (1024 * 1024))} Mo). Photo max 50 Mo • Vidéo max 500 Mo • Audio max 10 Mo.`,
      });
      return;
    }

    const uploadId = crypto.randomUUID();
    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40) || 'media';
    const finalFileName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${baseName}.${ext}`;
    const tmpPath = path.resolve(BILLBOARD_TMP_DIR, `${uploadId}.part`);
    const finalPath = path.resolve(BILLBOARD_MEDIA_DIR, finalFileName);

    if (
      !tmpPath.startsWith(BILLBOARD_TMP_DIR + path.sep) ||
      !finalPath.startsWith(BILLBOARD_MEDIA_DIR + path.sep)
    ) {
      res.status(400).json({ error: 'Chemin média invalide.' });
      return;
    }

    try {
      await fs.promises.writeFile(tmpPath, Buffer.alloc(0));
      await savePendingUploadSession({
        uploadId,
        ownerUserId: req.authUser!.id,
        kind,
        ext,
        mimeType: resolvedMime,
        finalFileName,
        tmpPath,
        finalPath,
        declaredTotalBytes: totalBytes,
        maxBytes,
        receivedEnd: 0,
        createdAtMs: Date.now(),
      });
      res.json({
        uploadId,
        finalFileName,
        chunkSizeHint:
          totalBytes <= 5 * 1024 * 1024
            ? 512 * 1024
            : totalBytes > 50 * 1024 * 1024
              ? 4 * 1024 * 1024
              : 2 * 1024 * 1024,
      });
    } catch (err) {
      console.error('Starter upload init error:', err);
      res.status(500).json({ error: "Impossible d'initialiser l'upload média sur le serveur." });
    }
  };

  const handleStarterUploadChunk = async (req: AuthenticatedRequest, res: Response) => {
    const uploadId = sanitizeText(req.headers['x-upload-id'], 80);
    const offset = Number(req.headers['x-chunk-offset']);
    const sess = await loadPendingUploadSession(uploadId);

    if (!sess || sess.ownerUserId !== req.authUser?.id) {
      res.status(404).json({ error: "Session d'upload introuvable ou expirée." });
      return;
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Bloc média vide.' });
      return;
    }
    if (!Number.isInteger(offset) || offset < 0 || offset + req.body.length > sess.maxBytes) {
      res.status(400).json({ error: 'Décalage de bloc invalide ou limite 50 Mo / 500 Mo dépassée.' });
      return;
    }

    try {
      const handle = await fs.promises.open(sess.tmpPath, 'r+');
      try {
        await handle.write(req.body, 0, req.body.length, offset);
      } finally {
        await handle.close();
      }
      sess.receivedEnd = Math.max(sess.receivedEnd, offset + req.body.length);
      await savePendingUploadSession(sess);
      res.json({ ok: true, receivedBytes: sess.receivedEnd });
    } catch (err) {
      console.error('Starter upload chunk write error:', err);
      res.status(500).json({ error: "Échec d'écriture d'un bloc média sur le serveur." });
    }
  };

  const handleStarterUploadComplete = async (req: AuthenticatedRequest, res: Response) => {
    const uploadId = sanitizeText(req.body?.uploadId, 80);
    const sess = await loadPendingUploadSession(uploadId);
    if (!sess || sess.ownerUserId !== req.authUser?.id) {
      res.status(404).json({ error: "Session d'upload introuvable." });
      return;
    }

    try {
      const stat = await fs.promises.stat(sess.tmpPath);
      if (stat.size <= 0 || stat.size > sess.maxBytes) {
        res.status(400).json({ error: 'Fichier média reçu incomplet ou invalide.' });
        return;
      }
      if (
        !sess.tmpPath.startsWith(BILLBOARD_TMP_DIR + path.sep) ||
        !sess.finalPath.startsWith(BILLBOARD_MEDIA_DIR + path.sep)
      ) {
        res.status(400).json({ error: 'Chemin média invalide.' });
        return;
      }
      await fs.promises.rename(sess.tmpPath, sess.finalPath);
      await deletePendingUploadSession(uploadId);

      const relativeUrl = `/media/panneau_publicitaire/${sess.finalFileName}`;
      const trustedOrigin = resolveTrustedPublicOrigin(req);
      const isEphemeralDevHost = /^https:\/\/ais-dev-/i.test(trustedOrigin);
      const url =
        trustedOrigin && !isEphemeralDevHost && trustedOrigin.startsWith('https://')
          ? `${trustedOrigin}${relativeUrl}`
          : relativeUrl;

      res.json({
        ok: true,
        url,
        relativeUrl,
        size: stat.size,
        mimeType: sess.mimeType,
      });
    } catch (err) {
      console.error('Starter upload complete error:', err);
      res.status(500).json({ error: "Impossible de finaliser l'enregistrement du média." });
    }
  };

  const handleStarterUploadAbort = async (req: AuthenticatedRequest, res: Response) => {
    const uploadId = sanitizeText(req.params.uploadId, 80);
    const sess = await loadPendingUploadSession(uploadId);
    if (sess && sess.ownerUserId === req.authUser?.id) {
      await deletePendingUploadSession(uploadId);
      await fs.promises.unlink(sess.tmpPath).catch(() => {});
    }
    res.json({ ok: true });
  };

  app.post('/api/admin/media/upload/init', requireAuth, requireRole('ADMIN'), handleStarterUploadInit);
  app.post(
    '/api/admin/media/upload/chunk',
    requireAuth,
    requireRole('ADMIN'),
    express.raw({ type: 'application/octet-stream', limit: '6mb' }),
    handleStarterUploadChunk
  );
  app.post('/api/admin/media/upload/complete', requireAuth, requireRole('ADMIN'), handleStarterUploadComplete);
  app.delete('/api/admin/media/upload/:uploadId', requireAuth, requireRole('ADMIN'), handleStarterUploadAbort);

  app.post('/api/media/upload/init', requireAuth, handleStarterUploadInit);
  app.post(
    '/api/media/upload/chunk',
    requireAuth,
    express.raw({ type: 'application/octet-stream', limit: '6mb' }),
    handleStarterUploadChunk
  );
  app.post('/api/media/upload/complete', requireAuth, handleStarterUploadComplete);
  app.delete('/api/media/upload/:uploadId', requireAuth, handleStarterUploadAbort);

  // =========================================================================
  // SUPABASE STORAGE (Plan gratuit sans carte, zéro /tmp, suppression Admin uniquement)
  // =========================================================================
  const MAX_SUPABASE_PHOTO_BYTES = 50 * 1024 * 1024;
  const MAX_SUPABASE_VIDEO_BYTES = 500 * 1024 * 1024;
  const MAX_SUPABASE_AUDIO_BYTES = 20 * 1024 * 1024;

  function getSupabaseStorageConfig(): { url: string; serviceKey: string; bucket: string } | null {
    const rawUrl = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
    const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
    const rawBucket = (process.env.SUPABASE_STORAGE_BUCKET || 'panneau_publicitaire').trim();
    if (!rawUrl || !serviceKey) return null;
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(parsed.hostname)) {
        return null;
      }
      const bucket = /^[a-zA-Z0-9._-]{1,63}$/.test(rawBucket) ? rawBucket : 'panneau_publicitaire';
      return { url: `${parsed.protocol}//${parsed.host}`, serviceKey, bucket };
    } catch {
      return null;
    }
  }

  function normalizeSupabaseObjectPath(rawPath: string): string | null {
    const cleaned = String(rawPath || '').trim().replace(/^\/+/, '').split('?')[0];
    if (!cleaned || cleaned.includes('..') || cleaned.includes('\\')) return null;
    if (!/^panneau_publicitaire\/[a-zA-Z0-9._-]+\.(jpg|jpeg|png|webp|mp4|mov|webm|mp3|wav|ogg|m4a|aac)$/i.test(cleaned)) {
      return null;
    }
    return cleaned;
  }

  function extractSupabaseObjectPathFromUrl(rawUrl: string, expectedOrigin: string, expectedBucket: string): string | null {
    const trimmed = String(rawUrl || '').trim().split('?')[0];
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (`${parsed.protocol}//${parsed.host}` !== expectedOrigin) return null;
      const prefix = `/storage/v1/object/public/${expectedBucket}/`;
      if (!parsed.pathname.startsWith(prefix)) return null;
      const rel = decodeURIComponent(parsed.pathname.slice(prefix.length));
      return normalizeSupabaseObjectPath(rel);
    } catch {
      return null;
    }
  }

  async function deleteSupabaseObjectByPath(objectPath: string): Promise<{ ok: boolean; status: number }> {
    const cfg = getSupabaseStorageConfig();
    if (!cfg) return { ok: false, status: 503 };
    const safePath = normalizeSupabaseObjectPath(objectPath);
    if (!safePath) return { ok: false, status: 400 };
    const encodedPath = safePath.split('/').map(encodeURIComponent).join('/');
    const resp = await fetch(`${cfg.url}/storage/v1/object/${encodeURIComponent(cfg.bucket)}/${encodedPath}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${cfg.serviceKey}`,
        apikey: cfg.serviceKey,
      },
    });
    if (resp.ok || resp.status === 404) return { ok: true, status: resp.status };
    return { ok: false, status: resp.status };
  }

  async function cleanupAdSupabaseMedia(ad: BillboardAd | undefined): Promise<void> {
    if (!ad) return;
    const cfg = getSupabaseStorageConfig();
    if (!cfg) return;
    const candidates = new Set<string>();
    const maybeCollect = (v: unknown) => {
      if (typeof v !== 'string') return;
      const objPath = extractSupabaseObjectPathFromUrl(v, cfg.url, cfg.bucket);
      if (objPath) candidates.add(objPath);
    };
    maybeCollect(ad.mediaUrl);
    maybeCollect(ad.imageUrl);
    maybeCollect(ad.videoUrl);
    maybeCollect(ad.audioUrl);
    if (Array.isArray(ad.imageUrls)) ad.imageUrls.forEach(maybeCollect);
    if (Array.isArray(ad.mediaItems)) {
      ad.mediaItems.forEach((m) => {
        maybeCollect(m?.mediaUrl);
        maybeCollect(m?.dataUrl);
      });
    }
    for (const objPath of candidates) {
      await deleteSupabaseObjectByPath(objPath).catch(() => {});
    }
  }

  app.post('/api/admin/media/supabase/sign-upload', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getSupabaseStorageConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Supabase Storage n'est pas encore configuré (ajoutez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans les variables serveur).",
      });
      return;
    }

    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'media.jpg';
    const kindRaw = sanitizeText(req.body?.kind, 12).toUpperCase();
    const kind: 'PHOTO' | 'VIDEO' | 'AUDIO' =
      kindRaw === 'VIDEO' ? 'VIDEO' : kindRaw === 'AUDIO' ? 'AUDIO' : 'PHOTO';
    const totalBytes = Number(req.body?.totalBytes);
    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const allowedMap =
      kind === 'VIDEO'
        ? BILLBOARD_VIDEO_EXT_MIME
        : kind === 'AUDIO'
          ? BILLBOARD_AUDIO_EXT_MIME
          : BILLBOARD_PHOTO_EXT_MIME;
    const resolvedMime = allowedMap[ext];
    if (!resolvedMime) {
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? 'Format vidéo non supporté (MP4, MOV, WEBM requis).'
            : kind === 'AUDIO'
              ? 'Format audio non supporté (MP3, WAV, OGG, M4A, WEBM requis).'
              : 'Format photo non supporté (JPG, PNG, WEBP requis).',
      });
      return;
    }

    const maxBytes =
      kind === 'VIDEO'
        ? MAX_SUPABASE_VIDEO_BYTES
        : kind === 'AUDIO'
          ? MAX_SUPABASE_AUDIO_BYTES
          : MAX_SUPABASE_PHOTO_BYTES;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxBytes) {
      const sizeMb = Math.round((Number(totalBytes) || 0) / (1024 * 1024));
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? `Fichier trop lourd (${sizeMb} Mo, max 500 Mo / 5 min max).`
            : kind === 'AUDIO'
              ? `Audio trop lourd (${sizeMb} Mo, max 20 Mo).`
              : `Fichier trop lourd (${sizeMb} Mo, max 50 Mo).`,
      });
      return;
    }

    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48) || 'media';
    const objectPath = `panneau_publicitaire/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${baseName}.${ext}`;
    const safePath = normalizeSupabaseObjectPath(objectPath);
    if (!safePath) {
      res.status(400).json({ error: 'Chemin média invalide.' });
      return;
    }

    try {
      const encodedPath = safePath.split('/').map(encodeURIComponent).join('/');
      const signResp = await fetch(
        `${cfg.url}/storage/v1/object/upload/sign/${encodeURIComponent(cfg.bucket)}/${encodedPath}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${cfg.serviceKey}`,
            apikey: cfg.serviceKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({}),
        }
      );
      const signData = (await signResp.json().catch(() => ({}))) as { url?: string; token?: string; message?: string; error?: string };
      if (!signResp.ok || !signData.url) {
        const rawErr = String(signData.message || signData.error || `Erreur Supabase (${signResp.status})`);
        const friendlyErr = /exceeded|size|too large|413/i.test(rawErr)
          ? 'Fichier trop lourd pour le plan gratuit Supabase (max 50 Mo par fichier).'
          : /bucket/i.test(rawErr)
            ? `Bucket Supabase "${cfg.bucket}" introuvable. Créez-le en mode Public dans Supabase Storage.`
            : rawErr;
        res.status(signResp.status >= 400 && signResp.status < 600 ? signResp.status : 502).json({
          error: friendlyErr,
        });
        return;
      }

      const signedUrl = signData.url.startsWith('http')
        ? signData.url
        : `${cfg.url}/storage/v1${signData.url.startsWith('/') ? '' : '/'}${signData.url}`;
      const publicUrl = `${cfg.url}/storage/v1/object/public/${encodeURIComponent(cfg.bucket)}/${encodedPath}`;

      res.json({
        ok: true,
        signedUrl,
        token: signData.token || '',
        objectPath: safePath,
        publicUrl,
        mimeType: resolvedMime,
        bucket: cfg.bucket,
      });
    } catch (err) {
      console.error('Supabase sign-upload error:', err);
      res.status(502).json({ error: 'Connexion vers Supabase Storage impossible. Vérifiez SUPABASE_URL et votre réseau.' });
    }
  });

  app.delete('/api/admin/media/supabase/object', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getSupabaseStorageConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Supabase Storage n'est pas encore configuré.",
      });
      return;
    }

    const rawPath = typeof req.body?.objectPath === 'string' ? req.body.objectPath : '';
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const safePath = rawPath
      ? normalizeSupabaseObjectPath(rawPath)
      : extractSupabaseObjectPathFromUrl(rawUrl, cfg.url, cfg.bucket);

    if (!safePath) {
      res.status(400).json({ error: 'Chemin média Supabase invalide.' });
      return;
    }

    try {
      const result = await deleteSupabaseObjectByPath(safePath);
      if (!result.ok) {
        res.status(result.status >= 400 && result.status < 600 ? result.status : 502).json({
          error: `Suppression Supabase échouée (${result.status}).`,
        });
        return;
      }
      res.json({ ok: true, deletedPath: safePath });
    } catch (err) {
      console.error('Supabase delete object error:', err);
      res.status(502).json({ error: 'Impossible de supprimer le fichier sur Supabase Storage.' });
    }
  });

  // =========================================================================
  // CLOUDINARY GRATUIT (Sans carte bancaire, zéro Blaze, zéro /tmp, suppression Admin uniquement)
  // =========================================================================
  function getCloudinaryConfig(): { cloudName: string; apiKey: string; apiSecret: string; folder: string } | null {
    let cloudName = (
      process.env.CLOUDINARY_CLOUD_NAME ||
      process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME ||
      process.env.VITE_CLOUDINARY_CLOUD_NAME ||
      ''
    ).trim();
    let apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
    let apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
    const rawCloudinaryUrl = (process.env.CLOUDINARY_URL || '').trim();
    if (rawCloudinaryUrl && (!cloudName || !apiKey || !apiSecret)) {
      try {
        const parsed = new URL(rawCloudinaryUrl);
        if (parsed.protocol === 'cloudinary:') {
          const uKey = decodeURIComponent(parsed.username || '').trim();
          const uSecret = decodeURIComponent(parsed.password || '').trim();
          const uCloud = (parsed.hostname || '').trim();
          if (uKey && uSecret && uCloud) {
            apiKey = apiKey || uKey;
            apiSecret = apiSecret || uSecret;
            cloudName = cloudName || uCloud;
          }
        }
      } catch {
        // ignore invalid CLOUDINARY_URL format
      }
    }
    const rawFolder = (
      process.env.CLOUDINARY_FOLDER ||
      process.env.NEXT_PUBLIC_CLOUDINARY_FOLDER ||
      'panneau_publicitaire'
    ).trim();
    if (!cloudName || !apiKey || !apiSecret) return null;
    if (/^(TON_API_KEY|TON_API_SECRET|YOUR_API_KEY|YOUR_API_SECRET|API_KEY|API_SECRET)$/i.test(apiKey) ||
        /^(TON_API_KEY|TON_API_SECRET|YOUR_API_KEY|YOUR_API_SECRET|API_KEY|API_SECRET)$/i.test(apiSecret)) {
      return null;
    }
    if (!/^[a-zA-Z0-9_-]{2,80}$/.test(cloudName)) return null;
    const folder = /^[a-zA-Z0-9_-]{1,64}$/.test(rawFolder) ? rawFolder : 'panneau_publicitaire';
    return { cloudName, apiKey, apiSecret, folder };
  }

  function signCloudinaryParams(params: Record<string, string | number>, apiSecret: string): string {
    const serialized = Object.keys(params)
      .filter((k) => params[k] !== undefined && params[k] !== null && String(params[k]) !== '')
      .sort()
      .map((k) => `${k}=${params[k]}`)
      .join('&');
    return crypto.createHash('sha1').update(`${serialized}${apiSecret}`).digest('hex');
  }

  function isAllowedCloudinaryPublicId(publicId: string, folder: string): boolean {
    if (!publicId || publicId.includes('..') || publicId.includes('\\')) return false;
    const escapedFolder = folder.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escapedFolder}/[a-zA-Z0-9._-]+$`).test(publicId);
  }

  function extractCloudinaryAssetFromUrl(
    rawUrl: string,
    cloudName: string,
    folder: string
  ): { resourceType: 'image' | 'video' | 'raw'; publicId: string } | null {
    const trimmed = String(rawUrl || '').trim().split('?')[0];
    if (!trimmed) return null;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'res.cloudinary.com') return null;
      const escapedCloud = cloudName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const match = parsed.pathname.match(
        new RegExp(`^/${escapedCloud}/(image|video|raw)/upload/(?:v\\d+/)?(.+)$`, 'i')
      );
      if (!match) return null;
      const resourceType = match[1].toLowerCase() as 'image' | 'video' | 'raw';
      const withoutExt = decodeURIComponent(match[2]).replace(/\.[a-z0-9]{1,8}$/i, '');
      if (!isAllowedCloudinaryPublicId(withoutExt, folder)) return null;
      return { resourceType, publicId: withoutExt };
    } catch {
      return null;
    }
  }

  async function destroyCloudinaryAsset(
    resourceType: 'image' | 'video' | 'raw',
    publicId: string
  ): Promise<{ ok: boolean; status: number }> {
    const cfg = getCloudinaryConfig();
    if (!cfg) return { ok: false, status: 503 };
    if (!isAllowedCloudinaryPublicId(publicId, cfg.folder)) return { ok: false, status: 400 };
    const timestamp = Math.floor(Date.now() / 1000);
    const params = { invalidate: 'true', public_id: publicId, timestamp };
    const signature = signCloudinaryParams(params, cfg.apiSecret);
    const body = new URLSearchParams({
      public_id: publicId,
      invalidate: 'true',
      timestamp: String(timestamp),
      api_key: cfg.apiKey,
      signature,
    });
    const resp = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/destroy`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    return { ok: resp.ok, status: resp.status };
  }

  async function cleanupAdCloudinaryMedia(ad: BillboardAd | undefined): Promise<void> {
    if (!ad) return;
    const cfg = getCloudinaryConfig();
    if (!cfg) return;
    const seen = new Set<string>();
    const targets: Array<{ resourceType: 'image' | 'video' | 'raw'; publicId: string }> = [];
    const maybeCollect = (v: unknown) => {
      if (typeof v !== 'string') return;
      const asset = extractCloudinaryAssetFromUrl(v, cfg.cloudName, cfg.folder);
      if (!asset) return;
      const key = `${asset.resourceType}:${asset.publicId}`;
      if (!seen.has(key)) {
        seen.add(key);
        targets.push(asset);
      }
    };
    maybeCollect(ad.mediaUrl);
    maybeCollect(ad.imageUrl);
    maybeCollect(ad.videoUrl);
    maybeCollect(ad.audioUrl);
    if (Array.isArray(ad.imageUrls)) ad.imageUrls.forEach(maybeCollect);
    if (Array.isArray(ad.mediaItems)) {
      ad.mediaItems.forEach((m) => {
        maybeCollect(m?.mediaUrl);
        maybeCollect(m?.dataUrl);
      });
    }
    for (const target of targets) {
      await destroyCloudinaryAsset(target.resourceType, target.publicId).catch(() => {});
    }
  }

  app.post('/api/admin/media/cloudinary/sign-upload', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getCloudinaryConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Cloudinary n'est pas encore configuré (ajoutez CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY et CLOUDINARY_API_SECRET dans les variables serveur).",
      });
      return;
    }

    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'media.jpg';
    const kindRaw = sanitizeText(req.body?.kind, 12).toUpperCase();
    const kind: 'PHOTO' | 'VIDEO' | 'AUDIO' =
      kindRaw === 'VIDEO' ? 'VIDEO' : kindRaw === 'AUDIO' ? 'AUDIO' : 'PHOTO';
    const totalBytes = Number(req.body?.totalBytes);
    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const allowedMap =
      kind === 'VIDEO'
        ? BILLBOARD_VIDEO_EXT_MIME
        : kind === 'AUDIO'
          ? BILLBOARD_AUDIO_EXT_MIME
          : BILLBOARD_PHOTO_EXT_MIME;
    const resolvedMime = allowedMap[ext];
    if (!resolvedMime) {
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? 'Format vidéo non supporté (MP4, MOV, WEBM requis).'
            : kind === 'AUDIO'
              ? 'Format audio non supporté (MP3, WAV, OGG, M4A, WEBM requis).'
              : 'Format photo non supporté (JPG, PNG, WEBP requis).',
      });
      return;
    }

    const maxBytes =
      kind === 'VIDEO'
        ? MAX_SUPABASE_VIDEO_BYTES
        : kind === 'AUDIO'
          ? MAX_SUPABASE_AUDIO_BYTES
          : MAX_SUPABASE_PHOTO_BYTES;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxBytes) {
      const sizeMb = Math.round((Number(totalBytes) || 0) / (1024 * 1024));
      res.status(400).json({
        error:
          kind === 'VIDEO'
            ? `Fichier trop lourd (${sizeMb} Mo, max 500 Mo / 5 min max).`
            : kind === 'AUDIO'
              ? `Audio trop lourd (${sizeMb} Mo, max 20 Mo).`
              : `Fichier trop lourd (${sizeMb} Mo, max 50 Mo).`,
      });
      return;
    }

    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 48) || 'media';
    const resourceType: 'image' | 'video' = kind === 'PHOTO' ? 'image' : 'video';
    const publicId = `${cfg.folder}/${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${baseName}`;
    if (!isAllowedCloudinaryPublicId(publicId, cfg.folder)) {
      res.status(400).json({ error: 'Identifiant média invalide.' });
      return;
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams({ public_id: publicId, timestamp }, cfg.apiSecret);
    const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/${resourceType}/upload`;

    res.json({
      ok: true,
      uploadUrl,
      cloudName: cfg.cloudName,
      apiKey: cfg.apiKey,
      timestamp,
      signature,
      publicId,
      folder: cfg.folder,
      resourceType,
      mimeType: resolvedMime,
    });
  });

  app.post('/api/client/media/cloudinary/sign-avatar', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getCloudinaryConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Cloudinary n'est pas encore configuré côté serveur.",
      });
      return;
    }

    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'avatar.jpg';
    const totalBytes = Number(req.body?.totalBytes);
    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const resolvedMime = BILLBOARD_PHOTO_EXT_MIME[ext];
    if (!resolvedMime) {
      res.status(400).json({ error: 'Format photo non supporté (JPG, PNG, WEBP requis).' });
      return;
    }

    const maxAvatarBytes = 10 * 1024 * 1024;
    if (!Number.isFinite(totalBytes) || totalBytes <= 0 || totalBytes > maxAvatarBytes) {
      const sizeMb = Math.round((Number(totalBytes) || 0) / (1024 * 1024));
      res.status(400).json({ error: `Photo trop lourde (${sizeMb} Mo, max 10 Mo).` });
      return;
    }

    const safeOwner = (req.authUser?.id || 'client').replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
    const baseName =
      rawFileName
        .replace(/\.[^.]+$/, '')
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 32) || 'avatar';
    const publicId = `${cfg.folder}/avatar_${safeOwner}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}_${baseName}`;
    if (!isAllowedCloudinaryPublicId(publicId, cfg.folder)) {
      res.status(400).json({ error: 'Identifiant photo invalide.' });
      return;
    }
    const timestamp = Math.floor(Date.now() / 1000);
    const signature = signCloudinaryParams({ public_id: publicId, timestamp }, cfg.apiSecret);
    const uploadUrl = `https://api.cloudinary.com/v1_1/${encodeURIComponent(cfg.cloudName)}/image/upload`;

    res.json({
      ok: true,
      uploadUrl,
      cloudName: cfg.cloudName,
      apiKey: cfg.apiKey,
      timestamp,
      signature,
      publicId,
      folder: cfg.folder,
      resourceType: 'image' as const,
      mimeType: resolvedMime,
    });
  });

  app.delete('/api/admin/media/cloudinary/asset', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const cfg = getCloudinaryConfig();
    if (!cfg) {
      res.status(503).json({
        notConfigured: true,
        error: "Cloudinary n'est pas encore configuré.",
      });
      return;
    }

    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const rawPublicId = typeof req.body?.publicId === 'string' ? req.body.publicId.trim() : '';
    const rawType = typeof req.body?.resourceType === 'string' ? req.body.resourceType.toLowerCase() : 'image';
    const parsedAsset = rawUrl
      ? extractCloudinaryAssetFromUrl(rawUrl, cfg.cloudName, cfg.folder)
      : rawPublicId && isAllowedCloudinaryPublicId(rawPublicId, cfg.folder)
        ? {
            resourceType: (rawType === 'video' ? 'video' : rawType === 'raw' ? 'raw' : 'image') as 'image' | 'video' | 'raw',
            publicId: rawPublicId,
          }
        : null;

    if (!parsedAsset) {
      res.status(400).json({ error: 'Référence média Cloudinary invalide.' });
      return;
    }

    try {
      const result = await destroyCloudinaryAsset(parsedAsset.resourceType, parsedAsset.publicId);
      if (!result.ok) {
        res.status(result.status >= 400 && result.status < 600 ? result.status : 502).json({
          error: `Suppression Cloudinary échouée (${result.status}).`,
        });
        return;
      }
      res.json({ ok: true, deletedPublicId: parsedAsset.publicId });
    } catch (err) {
      console.error('Cloudinary destroy error:', err);
      res.status(502).json({ error: 'Impossible de supprimer le fichier sur Cloudinary.' });
    }
  });

  app.get('/media/panneau_publicitaire/:filename', async (req, res) => {
    const rawName = String(req.params.filename || '').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(rawName)) {
      res.status(404).end();
      return;
    }
    const extMatch = rawName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : '';
    const mimeType =
      BILLBOARD_PHOTO_EXT_MIME[ext] || BILLBOARD_VIDEO_EXT_MIME[ext] || BILLBOARD_AUDIO_EXT_MIME[ext];
    if (!mimeType) {
      res.status(404).end();
      return;
    }
    const candidateDirs = [BILLBOARD_MEDIA_DIR, BUNDLED_MEDIA_DIR];
    let resolvedPath: string | null = null;
    for (const dir of candidateDirs) {
      const candidate = path.resolve(dir, rawName);
      if (!candidate.startsWith(dir + path.sep)) {
        res.status(403).end();
        return;
      }
      if (fs.existsSync(candidate)) {
        resolvedPath = candidate;
        break;
      }
    }
    if (!resolvedPath) {
      res.status(404).end();
      return;
    }

    try {
      const stat = await fs.promises.stat(resolvedPath);
      if (!stat.isFile()) {
        res.status(404).end();
        return;
      }

      res.setHeader('Content-Type', mimeType);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Cache-Control', 'public, max-age=86400');

      const rangeHeader = req.headers.range;
      if (rangeHeader && /^bytes=\d*-\d*$/.test(rangeHeader)) {
        if (stat.size === 0) {
          res.status(416).setHeader('Content-Range', 'bytes */0').end();
          return;
        }
        const [startStr, endStr] = rangeHeader.replace('bytes=', '').split('-');
        const start = startStr ? Math.min(stat.size - 1, Math.max(0, Number(startStr))) : 0;
        const end = endStr ? Math.min(stat.size - 1, Math.max(start, Number(endStr))) : stat.size - 1;
        const chunkLen = end - start + 1;
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
        res.setHeader('Content-Length', String(chunkLen));
        fs.createReadStream(resolvedPath, { start, end }).pipe(res);
        return;
      }

      res.setHeader('Content-Length', String(stat.size));
      fs.createReadStream(resolvedPath).pipe(res);
    } catch {
      res.status(404).end();
    }
  });

  // =========================================================================
  // RÈGLE 22 — PROTECTION DES FICHIERS, COFFRE SERVEUR PRIVÉ & CORBEILLE RÉCUPÉRABLE
  // =========================================================================
  const PRIVATE_FILES_DIR = path.resolve(DATA_DIR, 'private_files');

  const ensurePrivateFilesDir = () => {
    if (!fs.existsSync(PRIVATE_FILES_DIR)) {
      fs.mkdirSync(PRIVATE_FILES_DIR, { recursive: true });
    }
  };

  const SAFE_PRIVATE_EXTS = new Set([
    'txt', 'csv', 'json', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'mp4', 'mp3', 'doc', 'docx', 'xls', 'xlsx', 'zip',
  ]);

  const PRIVATE_MIME_MAP: Record<string, string> = {
    txt: 'text/plain; charset=utf-8',
    csv: 'text/csv; charset=utf-8',
    json: 'application/json; charset=utf-8',
    pdf: 'application/pdf',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    webp: 'image/webp',
    mp4: 'video/mp4',
    mp3: 'audio/mpeg',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    zip: 'application/zip',
  };

  app.get('/api/admin/files/overview', requireAuth, requireRole('ADMIN'), (_req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const db = getDb();
    const fileTrash = Array.isArray(db.fileTrash) ? db.fileTrash : [];
    const fileMetadata = Array.isArray(db.fileMetadata) ? db.fileMetadata : [];

    let serverMediaCount = 0;
    try {
      if (fs.existsSync(BILLBOARD_MEDIA_DIR)) {
        serverMediaCount = fs.readdirSync(BILLBOARD_MEDIA_DIR).filter((f) => !f.startsWith('.')).length;
      }
    } catch {}

    let privateServerFilesCount = 0;
    try {
      if (fs.existsSync(PRIVATE_FILES_DIR)) {
        privateServerFilesCount = fs.readdirSync(PRIVATE_FILES_DIR).filter((f) => !f.startsWith('.')).length;
      }
    } catch {}

    const activeAds = resolveBillboardAds(db, false);
    const cloudinaryAdsCount = activeAds.filter((a) =>
      String(a.videoUrl || a.videoDataUrl || a.mediaUrl || '').includes('res.cloudinary.com')
    ).length;
    const kycDocsCount = (db.identityVerifications || []).length +
      (db.providers || []).filter((p) => Boolean(p.idDocumentDataUrl || p.regulatedCertDataUrl)).length;
    const paymentProofsCount = (db.payments || []).filter((p) => Boolean(p.proofDataUrl)).length;
    const quoteOrChatAttachments =
      (db.quotes || []).filter((q) => Array.isArray((q as unknown as { attachments?: unknown[] }).attachments) && (q as unknown as { attachments: unknown[] }).attachments.length > 0).length +
      (db.conversations || []).filter((c) => (c.messages || []).some((m) => Boolean((m as unknown as { attachmentUrl?: string }).attachmentUrl))).length;

    res.json({
      ok: true,
      fileTrash,
      fileMetadata,
      audit: {
        adsTotal: activeAds.length,
        cloudinaryAdsCount,
        serverMediaCount,
        privateServerFilesCount,
        materialsCount: (db.materials || []).length,
        avatarsCount: (db.users || []).filter((u) => Boolean(u.avatarDataUrl || u.companyLogoDataUrl)).length,
        kycDocsCount,
        paymentProofsCount,
        quoteOrChatAttachments,
        noAutoDeletion: true,
        privateDocsNoPublicLink: true,
      },
    });
  });

  app.post('/api/admin/files/private-deposit', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const title = sanitizeText(req.body?.title, 180);
    const rawFileName = sanitizeText(req.body?.fileName, 160) || 'document-prive.txt';
    const contentBase64 = typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64.trim() : '';
    const isTest = req.body?.isTest === true;
    const rawCat = sanitizeText(req.body?.sourceCategory, 40);
    const sourceCategory: FileSourceCategory =
      rawCat === 'kyc_verification' || rawCat === 'paiements' || rawCat === 'admin_private_vault'
        ? rawCat
        : 'server_private';

    if (!title || !contentBase64) {
      res.status(400).json({ error: 'Titre et contenu du fichier privé requis.' });
      return;
    }

    const base64Body = contentBase64.includes(',') ? contentBase64.split(',').pop() || '' : contentBase64;
    const buffer = Buffer.from(base64Body, 'base64');
    if (buffer.length <= 0 || buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Taille du fichier privé invalide (1 octet à 10 Mo).' });
      return;
    }

    const extMatch = rawFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    const ext = extMatch ? extMatch[1] : 'txt';
    if (!SAFE_PRIVATE_EXTS.has(ext)) {
      res.status(400).json({ error: `Extension .${ext} non autorisée dans le coffre privé.` });
      return;
    }

    const mimeType = PRIVATE_MIME_MAP[ext] || 'application/octet-stream';
    const fileId = `priv_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const safeDiskBase = rawFileName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 90) || `doc.${ext}`;
    const diskFileName = `${fileId}_${safeDiskBase}`;
    ensurePrivateFilesDir();
    const targetPath = path.resolve(PRIVATE_FILES_DIR, diskFileName);
    if (!targetPath.startsWith(PRIVATE_FILES_DIR + path.sep)) {
      res.status(400).json({ error: 'Chemin de stockage privé invalide.' });
      return;
    }

    fs.writeFileSync(targetPath, buffer);
    const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
    const nowIso = new Date().toISOString();

    const db = getDb();
    if (!Array.isArray(db.fileMetadata)) db.fileMetadata = [];
    const record: FileMetadataRecord = {
      id: fileId,
      title,
      fileName: rawFileName,
      sourceCategory,
      visibility: 'ADMIN_ONLY',
      storageProvider: 'server_private',
      storagePathOrUrl: `private://${diskFileName}`,
      mimeType,
      sizeBytes: buffer.length,
      sha256,
      status: 'ACTIF',
      ownerUserId: req.authUser?.id,
      isTest,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.fileMetadata.unshift(record);
    addAdminLog('Dépôt document privé (sans lien public)', `${title} (${rawFileName})`);
    saveDatabase();

    res.json({ ok: true, item: record });
  });

  app.get('/api/admin/files/private/:fileId/content', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const fileId = sanitizeText(req.params.fileId, 128);
    if (!fileId || !/^[a-zA-Z0-9_-]+$/.test(fileId)) {
      res.status(400).json({ error: 'Identifiant fichier invalide.' });
      return;
    }
    const db = getDb();
    const meta = (db.fileMetadata || []).find((m) => m.id === fileId);
    const trashMeta = !meta ? (db.fileTrash || []).find((t) => t.originalDocId === fileId) : undefined;
    const rawRef = meta?.storagePathOrUrl || trashMeta?.storagePathOrUrl || '';
    if (!rawRef.startsWith('private://')) {
      res.status(404).json({ error: 'Document privé introuvable.' });
      return;
    }
    const diskName = rawRef.slice('private://'.length).trim();
    if (!diskName || diskName.includes('..') || diskName.includes('/') || diskName.includes('\\')) {
      res.status(403).json({ error: 'Chemin privé interdit.' });
      return;
    }
    const absPath = path.resolve(PRIVATE_FILES_DIR, diskName);
    if (!absPath.startsWith(PRIVATE_FILES_DIR + path.sep) || !fs.existsSync(absPath)) {
      res.status(404).json({ error: 'Fichier physique introuvable dans le coffre privé.' });
      return;
    }
    const mimeType = meta?.mimeType || trashMeta?.mimeType || 'application/octet-stream';
    const downloadName = (meta?.fileName || trashMeta?.fileName || 'document-prive').replace(/[^a-zA-Z0-9._-]/g, '_');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${downloadName}"`);
    fs.createReadStream(absPath).pipe(res);
  });

  app.post('/api/admin/files/trash', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const db = getDb();
    if (!Array.isArray(db.fileTrash)) db.fileTrash = [];
    if (!Array.isArray(db.fileMetadata)) db.fileMetadata = [];

    const originalDocId = sanitizeText(req.body?.originalDocId, 128);
    const fileName = sanitizeText(req.body?.fileName, 200);
    const title = sanitizeText(req.body?.title, 200) || fileName;
    const reason = sanitizeText(req.body?.reason, 300) || 'Mise en corbeille récupérable par l’Admin';
    const originalSource = (sanitizeText(req.body?.originalSource, 40) || 'server_private') as FileSourceCategory;
    const isTest = req.body?.isTest === true;

    if (!originalDocId || !fileName) {
      res.status(400).json({ error: 'originalDocId et fileName requis pour la mise en corbeille.' });
      return;
    }

    const metaItem = db.fileMetadata.find((m) => m.id === originalDocId);
    if (metaItem) {
      metaItem.status = 'CORBEILLE';
      metaItem.updatedAt = new Date().toISOString();
    }

    const existingTrashed = db.fileTrash.find(
      (t) => t.originalDocId === originalDocId && t.status === 'TRASHED'
    );
    if (existingTrashed) {
      res.json({ ok: true, trashItem: existingTrashed, fileTrash: db.fileTrash, fileMetadata: db.fileMetadata });
      return;
    }

    const trashItem: FileTrashRecord = {
      id: `trash_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      fileName,
      title,
      originalSource,
      originalDocId,
      storageProvider:
        (metaItem?.storageProvider || sanitizeText(req.body?.storageProvider, 30) || 'server_private') as FileStorageProvider,
      storagePathOrUrl: metaItem?.storagePathOrUrl || sanitizeText(req.body?.storagePathOrUrl, 500) || undefined,
      mimeType: metaItem?.mimeType || sanitizeText(req.body?.mimeType, 100) || undefined,
      sizeBytes: metaItem?.sizeBytes ?? (Number(req.body?.sizeBytes) || undefined),
      sha256: metaItem?.sha256 || sanitizeText(req.body?.sha256, 128) || undefined,
      isPrivate: metaItem ? metaItem.visibility === 'ADMIN_ONLY' : Boolean(req.body?.isPrivate),
      snapshotPayload: metaItem ? (structuredClone(metaItem) as unknown as Record<string, unknown>) : undefined,
      status: 'TRASHED',
      reason,
      trashedAt: new Date().toISOString(),
      trashedBy: req.authUser?.email || 'Boss Admin',
      isTest,
    };
    db.fileTrash.unshift(trashItem);
    addAdminLog('Mise en corbeille fichier (récupérable)', `${title} (${fileName})`);
    saveDatabase();
    res.json({ ok: true, trashItem, fileTrash: db.fileTrash, fileMetadata: db.fileMetadata });
  });

  app.post('/api/admin/files/trash/:trashId/restore', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const trashId = sanitizeText(req.params.trashId, 128);
    const db = getDb();
    if (!Array.isArray(db.fileTrash)) db.fileTrash = [];
    if (!Array.isArray(db.fileMetadata)) db.fileMetadata = [];

    const item = db.fileTrash.find((t) => t.id === trashId);
    if (!item) {
      res.status(404).json({ error: 'Élément introuvable dans la corbeille.' });
      return;
    }

    if (item.originalSource === 'publicites' && item.snapshotPayload) {
      const adId = item.originalDocId;
      if (Array.isArray(db.deletedBillboardAdIds)) {
        db.deletedBillboardAdIds = db.deletedBillboardAdIds.filter((id) => id !== adId);
      }
      if (!db.billboardAds.some((a) => a.id === adId)) {
        db.billboardAds.unshift(structuredClone(item.snapshotPayload) as unknown as BillboardAd);
      }
    }

    const meta = db.fileMetadata.find((m) => m.id === item.originalDocId);
    if (meta) {
      meta.status = 'ACTIF';
      meta.updatedAt = new Date().toISOString();
    } else if (item.storageProvider === 'server_private' && item.snapshotPayload) {
      const snap = item.snapshotPayload as unknown as FileMetadataRecord;
      if (snap.id && snap.storagePathOrUrl) {
        db.fileMetadata.unshift({ ...snap, status: 'ACTIF', updatedAt: new Date().toISOString() });
      }
    }

    item.status = 'RESTORED';
    item.restoredAt = new Date().toISOString();
    addAdminLog('Restauration depuis corbeille fichiers', `${item.title} (${item.fileName})`);
    saveDatabase();

    res.json({
      ok: true,
      restoredItem: item,
      fileTrash: db.fileTrash,
      fileMetadata: db.fileMetadata,
      billboardAds: resolveBillboardAds(db, false),
    });
  });

  app.delete('/api/admin/files/trash/:trashId/permanent', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    const trashId = sanitizeText(req.params.trashId, 128);
    const confirmPermanent = req.body?.confirmPermanent === true;
    const confirmFileName = sanitizeText(req.body?.confirmFileName, 200);

    const db = getDb();
    if (!Array.isArray(db.fileTrash)) db.fileTrash = [];
    if (!Array.isArray(db.fileMetadata)) db.fileMetadata = [];

    const idx = db.fileTrash.findIndex((t) => t.id === trashId);
    if (idx === -1) {
      res.status(404).json({ error: 'Élément introuvable dans la corbeille.' });
      return;
    }
    const target = db.fileTrash[idx];

    const matchesExactName =
      confirmFileName.length > 0 &&
      (confirmFileName === target.fileName || confirmFileName === target.title);
    if (!confirmPermanent || !matchesExactName) {
      res.status(400).json({
        error: `Confirmation explicite requise : saisissez le nom exact « ${target.fileName} » pour supprimer définitivement.`,
        expectedFileName: target.fileName,
      });
      return;
    }

    if (target.storageProvider === 'server_private' && target.storagePathOrUrl?.startsWith('private://')) {
      const diskName = target.storagePathOrUrl.slice('private://'.length).trim();
      if (diskName && !diskName.includes('..') && !diskName.includes('/') && !diskName.includes('\\')) {
        const absPath = path.resolve(PRIVATE_FILES_DIR, diskName);
        if (absPath.startsWith(PRIVATE_FILES_DIR + path.sep) && fs.existsSync(absPath)) {
          await fs.promises.unlink(absPath).catch(() => {});
        }
      }
    }

    if (target.originalSource === 'publicites' && !target.isTest && target.snapshotPayload) {
      const adSnap = target.snapshotPayload as unknown as BillboardAd;
      await cleanupAdSupabaseMedia(adSnap).catch(() => {});
      await cleanupAdCloudinaryMedia(adSnap).catch(() => {});
    }

    db.fileTrash = db.fileTrash.filter((t) => t.id !== trashId && t.originalDocId !== target.originalDocId);
    db.fileMetadata = db.fileMetadata.filter((m) => m.id !== target.originalDocId);
    addAdminLog('Suppression définitive fichier confirmée', `${target.title} (${target.fileName})`);
    saveDatabase();

    res.json({
      ok: true,
      permanentlyDeletedId: trashId,
      fileTrash: db.fileTrash,
      fileMetadata: db.fileMetadata,
    });
  });
}
