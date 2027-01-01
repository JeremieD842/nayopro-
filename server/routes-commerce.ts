// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import crypto from 'node:crypto';
import type { Express } from 'express';
import { extractCdfFromLabel } from '../src/lib/currencyMath.ts';
import { validatePayerIdentity } from '../shared/paymentValidation.ts';
import {
  getCommuneCoords,
  getProviderCoords,
  haversineDistanceKm,
  normalizeKinshasaPhone,
} from '../src/lib/geo.ts';
import {
  addAdminLog,
  detectSuspectWords,
  expireOutdatedSubscriptions,
  generateNextMatricule,
  getDb,
  recordTraceability,
  sanitizeUser,
  saveDatabase,
} from './store.ts';
import { resolveInvoiceCategory, sealInvoiceRecord } from './invoiceSecurity.ts';
import type {
  ConversationMessage,
  CurrencyCode,
  ExpertProfile,
  InvoiceRecord,
  JobOffer,
  JobOfferType,
  MachineryRental,
  MaterialOrderStatus,
  QuoteRequest,
  ReportItem,
  SosAlert,
  UrgentBroadcast,
  WaitingDemand,
} from '../src/types.ts';
import {
  type AuthenticatedRequest,
  autoPauseOnThreeReports,
  checkPublicActionRateLimit,
  getClientIp,
  isSafeAttachmentDataUrl,
  isSafeMediaDataUrl,
  normalizeSearchStr,
  notifyAdminClientEvent,
  optionalAuth,
  requireAuth,
  requireRole,
  sanitizeText,
} from './serverContext.ts';

export function registerCommerceRoutes(app: Express): void {
  app.get('/api/my/orders', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const quotes = db.quotes.filter((q) => q.clientId === userId);
    const materialOrders = db.materialOrders.filter((m) => m.clientId === userId);
    const applications = db.applications.filter((a) => a.candidateUserId === userId);
    const invoices = (db.invoices || []).filter((inv) => inv.clientId === userId);
    const demands = (db.waitingDemands || []).filter((d) => d.userId === userId);
    res.json({ quotes, materialOrders, applications, invoices, demands });
  });

  app.post('/api/quotes', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    expireOutdatedSubscriptions();
    const providerId = sanitizeText(req.body?.providerId, 60);
    const primaryProvider = db.providers.find((p) => p.id === providerId && p.subscriptionStatus === 'ACTIF');
    if (!primaryProvider) {
      res.status(403).json({ error: 'Ce prestataire n’est pas actif actuellement et ne peut pas recevoir de demande.' });
      return;
    }

    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (primaryProvider.userId === user.id || (user.providerId && user.providerId === primaryProvider.id)) {
      res.status(403).json({ error: 'Vous ne pouvez pas envoyer une demande de devis à votre propre profil.' });
      return;
    }

    const service = sanitizeText(req.body?.service, 140) || primaryProvider.profession;
    const problemCategory = sanitizeText(req.body?.problemCategory, 100) || service;
    const problemChecklist = Array.isArray(req.body?.problemChecklist)
      ? req.body.problemChecklist.map((c: unknown) => sanitizeText(c, 80)).filter(Boolean).slice(0, 8)
      : [];
    const urgencyRaw = sanitizeText(req.body?.urgency, 20);
    const urgency: QuoteRequest['urgency'] =
      urgencyRaw === 'Urgente' || urgencyRaw === "Aujourd'hui" ? urgencyRaw : 'Normale';
    const province = sanitizeText(req.body?.province, 60) || user.province || primaryProvider.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune;
    const quartier = sanitizeText(req.body?.quartier, 80) || user.quartier || '';
    const avenue = sanitizeText(req.body?.avenue, 100) || user.avenue || '';
    const address = sanitizeText(req.body?.address, 200) || `${commune}${quartier ? ` · Q/${quartier}` : ''}`;
    const details = sanitizeText(req.body?.details, 800);
    const desiredDate = sanitizeText(req.body?.desiredDate, 40) || new Date().toISOString().slice(0, 10);
    const budgetCdf = sanitizeText(req.body?.budgetCdf, 80) || 'À discuter';
    const photoName = sanitizeText(req.body?.photoName, 120) || undefined;
    const photosDataUrls = Array.isArray(req.body?.photosDataUrls)
      ? req.body.photosDataUrls.map((p: unknown) => isSafeAttachmentDataUrl(p)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 4)
      : [];
    const videoDataUrl = isSafeMediaDataUrl(req.body?.videoDataUrl);
    const dispatchToTopDispo = Boolean(req.body?.dispatchToTopDispo);

    if (!service || !details) {
      res.status(400).json({ error: 'Veuillez préciser le problème et les détails de votre demande.' });
      return;
    }

    const targetProviders: ExpertProfile[] = [primaryProvider];
    if (dispatchToTopDispo) {
      const origin = getCommuneCoords(commune, province);
      const nearbyDispo = db.providers
        .filter(
          (p) =>
            p.id !== primaryProvider.id &&
            p.userId !== user.id &&
            p.id !== user.providerId &&
            p.subscriptionStatus === 'ACTIF' &&
            p.accountCategory === primaryProvider.accountCategory &&
            (p.departmentId === primaryProvider.departmentId || p.dispoNow)
        )
        .sort((a, b) => {
          const da = haversineDistanceKm(origin, getProviderCoords(a)) - (a.dispoNow ? 5 : 0);
          const dbDist = haversineDistanceKm(origin, getProviderCoords(b)) - (b.dispoNow ? 5 : 0);
          return da - dbDist;
        })
        .slice(0, 3);
      targetProviders.push(...nearbyDispo);
    }

    const quoteGroupId = `grp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const createdQuotes: QuoteRequest[] = [];
    const nowIso = new Date().toISOString();

    const isClientPreview = Boolean(req.authUser?.isClientPreview);
    for (const prov of targetProviders) {
      const rawQuoteNumber = generateNextMatricule('DEV');
      const quoteNumber = isClientPreview ? `TEST-${rawQuoteNumber}` : rawQuoteNumber;
      const quote: QuoteRequest = {
        id: `${isClientPreview ? 'test-qt' : 'qt'}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        quoteGroupId,
        quoteNumber,
        clientId: user.id,
        clientName: user.name,
        clientMatricule: user.matricule || (isClientPreview ? 'TEST-CL-APERCU' : 'NAYO-CL-0000'),
        clientPhone: user.phone,
        providerId: prov.id,
        providerName: prov.name,
        providerMatricule: prov.matricule,
        service,
        problemCategory,
        problemChecklist,
        urgency,
        province,
        commune,
        quartier: quartier || undefined,
        avenue: avenue || undefined,
        address,
        details,
        photoName,
        photosDataUrls,
        videoDataUrl,
        desiredDate,
        budgetCdf,
        status: 'En attente',
        locked: false,
        ...(isClientPreview ? { isTestOrder: true } : {}),
        createdAt: nowIso,
      };
      db.quotes.unshift(quote);
      if (!isClientPreview) {
        prov.requestsCount += 1;
      }
      createdQuotes.push(quote);

      if (isClientPreview) {
        continue;
      }

      const partnerUser = db.users.find((u) => u.id === prov.userId);
      const quoteText = `Demande de devis ${quoteNumber} (${urgency}) : ${service} (${province} · ${commune}). ${details}`;
      const matchedKeywords = detectSuspectWords(quoteText);
      const existingConv = db.conversations.find(
        (c) => c.clientUserId === user.id && c.partnerUserId === prov.userId
      );
      const msg: ConversationMessage = {
        id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        senderUserId: user.id,
        senderName: user.name,
        senderRole: user.role,
        senderMatricule: user.matricule || 'NAYO-CL-0000',
        text: quoteText,
        suspectFlagged: matchedKeywords.length > 0,
        matchedKeywords,
        createdAt: nowIso,
      };
      if (existingConv) {
        existingConv.messages.push(msg);
        existingConv.lastMessageAt = nowIso;
        if (matchedKeywords.length > 0) {
          existingConv.hasSuspectWords = true;
          existingConv.suspectKeywords = Array.from(new Set([...existingConv.suspectKeywords, ...matchedKeywords]));
        }
      } else {
        db.conversations.unshift({
          id: `conv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          clientUserId: user.id,
          clientName: user.name,
          clientMatricule: user.matricule || 'NAYO-CL-0000',
          clientPhone: user.phone,
          partnerUserId: prov.userId,
          partnerProviderId: prov.id,
          partnerName: prov.name,
          partnerMatricule: prov.matricule || partnerUser?.matricule || 'NAYO-EX-0000',
          partnerPhone: prov.phone,
          partnerCategory: prov.accountCategory,
          subject: service,
          contextType: prov.accountCategory,
          messages: [msg],
          reported: false,
          reportCount: 0,
          hasSuspectWords: matchedKeywords.length > 0,
          suspectKeywords: matchedKeywords,
          lastMessageAt: nowIso,
          createdAt: nowIso,
        });
      }
    }

    if (!isClientPreview) {
      recordTraceability({
        category: 'DEVIS',
        actorUserId: user.id,
        actorName: user.name,
        actorMatricule: user.matricule,
        actorPhone: user.phone,
        targetName: primaryProvider.name,
        targetMatricule: primaryProvider.matricule,
        province,
        commune,
        quartier: quartier || undefined,
        avenue: avenue || undefined,
        summary: `Devis envoyé (${createdQuotes.length} prestataire(s)) : ${service} — ${urgency}.`,
        refCode: createdQuotes[0].quoteNumber,
      });
      const quoteNotif = notifyAdminClientEvent(db, {
        type: 'DEVIS',
        title: `Nouveau devis ${createdQuotes[0].quoteNumber} (${urgency})`,
        summary: `${user.name} demande « ${service} » auprès de ${primaryProvider.name} (${commune}).`,
        clientName: user.name,
        clientPhone: user.phone,
        commune,
        refCode: createdQuotes[0].quoteNumber,
        targetMenu: 'quotes',
      });
      if (!saveDatabase()) {
        const createdIds = new Set(createdQuotes.map((q) => q.id));
        db.quotes = db.quotes.filter((q) => !createdIds.has(q.id));
        for (const prov of targetProviders) {
          prov.requestsCount = Math.max(0, prov.requestsCount - 1);
        }
        if (Array.isArray(db.adminNotifications)) {
          db.adminNotifications = db.adminNotifications.filter((n) => n.id !== quoteNotif.id);
        }
        res.status(503).json({
          error: "Le devis n'a pas pu être enregistré sur le serveur. Aucune perte silencieuse : veuillez réessayer.",
        });
        return;
      }
    }
    res.status(201).json({
      quote: createdQuotes[0],
      dispatchedQuotes: createdQuotes,
      quoteGroupId,
      ...(isClientPreview
        ? {
            isTestOrder: true,
            testNotice:
              'Devis simulé (TEST) en mode Aperçu Client : aucun devis réel enregistré, aucun paiement créé, aucune notification envoyée au prestataire.',
          }
        : {}),
    });
  });

  // RÉPONSE OFFICIELLE PRESTATAIRE AU DEVIS
  app.post('/api/quotes/:id/respond', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!provider || !quote || quote.providerId !== provider.id) {
      res.status(404).json({ error: 'Demande de devis introuvable.' });
      return;
    }
    if (quote.locked) {
      res.status(403).json({ error: 'Ce devis est déjà accepté et verrouillé.' });
      return;
    }

    const description = sanitizeText(req.body?.description, 600);
    const quantity = Math.max(1, Number(req.body?.quantity) || 1);
    const unitPriceCdf = Number(req.body?.unitPriceCdf);
    const totalInput = Number(req.body?.totalCdf);
    const totalCdf =
      Number.isFinite(totalInput) && totalInput > 0
        ? Math.round(totalInput)
        : Number.isFinite(unitPriceCdf) && unitPriceCdf > 0
          ? Math.round(quantity * unitPriceCdf)
          : 0;
    const estimatedDate = sanitizeText(req.body?.estimatedDate, 60) || quote.desiredDate;

    if (!description || totalCdf <= 0) {
      res.status(400).json({ error: 'Description détaillée et montant total valides requis.' });
      return;
    }

    const quoteNumber = quote.quoteNumber || generateNextMatricule('DEV');
    quote.quoteNumber = quoteNumber;
    quote.proposal = {
      quoteNumber,
      description,
      quantity,
      unitPriceCdf: Number.isFinite(unitPriceCdf) && unitPriceCdf > 0 ? Math.round(unitPriceCdf) : Math.round(totalCdf / quantity),
      totalCdf,
      estimatedDate,
      respondedAt: new Date().toISOString(),
    };
    quote.status = 'Proposé';
    saveDatabase();
    res.json({ quote });
  });

  // DÉCISION CLIENT SUR DEVIS (ACCEPTER -> VERROUILLE + FACTURE / REFUSER / NÉGOCIER)
  app.patch('/api/quotes/:id/client-decision', requireAuth, requireRole('CLIENT'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!user || !quote || quote.clientId !== user.id) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    if (quote.locked) {
      res.status(403).json({ error: 'Ce devis est verrouillé après acceptation et ne peut plus être modifié.' });
      return;
    }

    const decision = sanitizeText(req.body?.decision, 20).toUpperCase();
    const negotiationNote = sanitizeText(req.body?.negotiationNote, 300);
    const paymentMethodRaw = sanitizeText(req.body?.paymentMethod, 40) as InvoiceRecord['paymentMethod'];
    const paymentMethod: InvoiceRecord['paymentMethod'] =
      paymentMethodRaw || 'Mobile Money';

    let invoice: InvoiceRecord | null = null;
    if (decision === 'ACCEPTER') {
      quote.status = 'Acceptée';
      quote.locked = true;
      const provider = db.providers.find((p) => p.id === quote.providerId);
      const amountCdf = quote.proposal?.totalCdf || extractCdfFromLabel(quote.budgetCdf) || 50000;
      const invoiceNumber = generateNextMatricule('FAC');
      invoice = {
        id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        invoiceNumber,
        quoteId: quote.id,
        clientId: user.id,
        clientName: user.name,
        clientMatricule: user.matricule || 'NAYO-CL-0000',
        clientPhone: user.phone,
        providerId: quote.providerId,
        providerName: quote.providerName,
        providerMatricule: quote.providerMatricule || provider?.matricule || 'NAYO-EX-0000',
        providerPhone: provider?.phone || '',
        service: quote.service,
        description: quote.proposal?.description || quote.details,
        amountCdf,
        currency: 'CDF',
        paymentMethod,
        tvaApplicable: false,
        beforePhotos: quote.photosDataUrls || [],
        afterPhotos: [],
        locked: true,
        disputeFlagged: false,
        createdAt: new Date().toISOString(),
      };
      db.invoices.unshift(invoice);
      quote.invoiceId = invoice.id;
      recordTraceability({
        category: 'FACTURE',
        actorUserId: user.id,
        actorName: user.name,
        actorMatricule: user.matricule,
        actorPhone: user.phone,
        targetName: quote.providerName,
        targetMatricule: invoice.providerMatricule,
        province: quote.province,
        commune: quote.commune,
        quartier: quote.quartier,
        avenue: quote.avenue,
        summary: `Devis ${quote.quoteNumber || quote.id} accepté & verrouillé -> Facture ${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF — TVA non applicable).`,
        refCode: invoiceNumber,
      });
    } else if (decision === 'REFUSER') {
      quote.status = 'Refusée';
    } else if (decision === 'NEGOCIER') {
      quote.status = 'Négociation';
      if (quote.proposal) {
        quote.proposal.negotiationNote = negotiationNote || 'Souhaite discuter du tarif.';
      }
    } else {
      res.status(400).json({ error: 'Décision invalide (ACCEPTER, REFUSER ou NEGOCIER).' });
      return;
    }

    saveDatabase();
    res.json({ quote, invoice });
  });

  // FACTURES OFFICIELLES VERROUILLÉES (NAYO-FAC-XXX — TVA NON APPLICABLE)
  app.get('/api/my/invoices', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const list =
      user.role === 'ADMIN'
        ? db.invoices || []
        : (db.invoices || []).filter((inv) => inv.clientId === user.id || (user.providerId && inv.providerId === user.providerId));
    res.json({ invoices: list });
  });

  app.post('/api/invoices', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }
    const quoteId = sanitizeText(req.body?.quoteId, 60) || undefined;
    const linkedQuote = quoteId ? db.quotes.find((q) => q.id === quoteId && q.providerId === provider.id) : undefined;
    const clientMatriculeInput = sanitizeText(req.body?.clientMatricule, 30).toUpperCase();
    const clientUser = linkedQuote
      ? db.users.find((u) => u.id === linkedQuote.clientId)
      : clientMatriculeInput
        ? db.users.find((u) => u.matricule?.toUpperCase() === clientMatriculeInput)
        : undefined;

    const service = sanitizeText(req.body?.service, 140) || linkedQuote?.service || provider.profession;
    const description = sanitizeText(req.body?.description, 500) || linkedQuote?.proposal?.description || linkedQuote?.details || service;
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    const currency: CurrencyCode = currencyRaw === 'USD' ? 'USD' : currencyRaw === 'EUR' ? 'EUR' : 'CDF';
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    type SafeLineItem = { label: string; quantity: number; unitPrice: number; total: number };
    const safeItems: SafeLineItem[] = rawItems
      .slice(0, 20)
      .map((it: Record<string, unknown>): SafeLineItem | null => {
        const label = sanitizeText(it?.label, 120);
        const qty = Math.max(1, Math.min(10000, Math.round(Number(it?.quantity) || 1)));
        const unit = Math.max(0, Math.round(Number(it?.unitPrice) || 0));
        return label && unit > 0 ? { label, quantity: qty, unitPrice: unit, total: qty * unit } : null;
      })
      .filter((v: SafeLineItem | null): v is SafeLineItem => Boolean(v));

    const computedFromItems = safeItems.reduce((sum: number, item: SafeLineItem) => sum + item.total, 0);
    const amountCdf = computedFromItems > 0
      ? computedFromItems
      : Math.round(Number(req.body?.amountCdf) || linkedQuote?.proposal?.totalCdf || 0);
    const quantity = safeItems.length > 0
      ? safeItems.reduce((sum: number, item: SafeLineItem) => sum + item.quantity, 0)
      : Math.max(1, Math.round(Number(req.body?.quantity) || linkedQuote?.proposal?.quantity || 1));
    const unitPriceCdf = safeItems.length === 1
      ? safeItems[0].unitPrice
      : Math.round(amountCdf / quantity);
    const originalCurrency = sanitizeText(req.body?.originalCurrency, 10).toUpperCase() || currency;
    const rawOriginalAmount = Number(req.body?.originalAmount);
    const originalAmount = Number.isFinite(rawOriginalAmount) && rawOriginalAmount > 0 ? rawOriginalAmount : amountCdf;

    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Mobile Money') as InvoiceRecord['paymentMethod'];
    const beforePhotos = Array.isArray(req.body?.beforePhotos)
      ? req.body.beforePhotos.map((p: unknown) => isSafeAttachmentDataUrl(p)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 3)
      : linkedQuote?.photosDataUrls || [];
    const afterPhotos = Array.isArray(req.body?.afterPhotos)
      ? req.body.afterPhotos.map((p: unknown) => isSafeAttachmentDataUrl(p)).filter((v: string | undefined): v is string => Boolean(v)).slice(0, 3)
      : [];

    if (amountCdf <= 0 || !service) {
      res.status(400).json({ error: 'Service et montant valides requis pour émettre la facture.' });
      return;
    }

    // Référence unique STRICTEMENT générée côté serveur (jamais par le navigateur)
    const invoiceNumber = generateNextMatricule('FAC');
    const invoice: InvoiceRecord = {
      id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      quoteId: linkedQuote?.id,
      invoiceCategory: resolveInvoiceCategory(provider.accountCategory || provider.accountType),
      clientId: clientUser?.id || linkedQuote?.clientId || 'client-direct',
      clientName: clientUser?.name || linkedQuote?.clientName || sanitizeText(req.body?.clientName, 80) || 'Client NAYOpro',
      clientMatricule: clientUser?.matricule || linkedQuote?.clientMatricule || clientMatriculeInput || 'NAYO-CL-DIRECT',
      clientPhone: clientUser?.phone || linkedQuote?.clientPhone || sanitizeText(req.body?.clientPhone, 30) || '',
      providerId: provider.id,
      providerName: provider.name,
      providerMatricule: provider.matricule || 'NAYO-EX-0000',
      providerPhone: provider.phone,
      service,
      description,
      quantity,
      unitPriceCdf,
      amountCdf,
      currency,
      items: safeItems.length > 0 ? safeItems : undefined,
      paymentMethod,
      tvaApplicable: false,
      beforePhotos,
      afterPhotos,
      locked: true,
      disputeFlagged: false,
      createdAt: new Date().toISOString(),
    };

    // Aucune facture manuelle marquée payée sans confirmation réelle côté serveur !
    sealInvoiceRecord(invoice, db.exchangeRates, {
      category: invoice.invoiceCategory,
      actorName: user?.name || provider.name,
      actorRole: user?.role || 'PRESTATAIRE',
      originalAmount,
      originalCurrency,
      paymentConfirmed: false,
    });

    const prevQuoteInvoiceId = linkedQuote?.invoiceId;
    const prevQuoteLocked = linkedQuote?.locked;
    const prevQuoteStatus = linkedQuote?.status;
    const prevRevenue = provider.declaredRevenueCdf;

    db.invoices.unshift(invoice);
    if (linkedQuote) {
      linkedQuote.invoiceId = invoice.id;
      linkedQuote.locked = true;
      if (linkedQuote.status !== 'Terminée') linkedQuote.status = 'Terminée';
    }
    provider.declaredRevenueCdf += amountCdf;

    if (!saveDatabase()) {
      db.invoices = db.invoices.filter((i) => i.id !== invoice.id);
      if (linkedQuote) {
        linkedQuote.invoiceId = prevQuoteInvoiceId;
        linkedQuote.locked = prevQuoteLocked;
        if (prevQuoteStatus) linkedQuote.status = prevQuoteStatus;
      }
      provider.declaredRevenueCdf = prevRevenue;
      res.status(503).json({
        error: 'Enregistrement serveur impossible. La facture n’a pas été émise, veuillez réessayer.',
      });
      return;
    }

    notifyAdminClientEvent(db, {
      type: 'FACTURE',
      dedupeKey: `inv_issued:${invoice.id}`,
      title: `Facture officielle ${invoiceNumber}`,
      summary: `${provider.name} → ${invoice.clientName} : ${amountCdf.toLocaleString('fr-FR')} CDF (en attente de paiement).`,
      clientName: invoice.clientName,
      commune: provider.commune,
      refCode: invoiceNumber,
      targetMenu: 'quotes',
    });

    recordTraceability({
      category: 'FACTURE',
      actorUserId: user?.id,
      actorName: provider.name,
      actorMatricule: provider.matricule,
      actorPhone: provider.phone,
      targetName: invoice.clientName,
      targetMatricule: invoice.clientMatricule,
      province: provider.province,
      commune: provider.commune,
      summary: `Facture officielle signée ${invoiceNumber} générée (${amountCdf.toLocaleString('fr-FR')} CDF — en attente de paiement).`,
      refCode: invoiceNumber,
    });
    res.status(201).json({ invoice });
  });

  app.patch('/api/invoices/:id', requireAuth, (_req, res) => {
    res.status(403).json({
      error: 'Sécurité NAYOpro : une facture officielle est verrouillée et ne peut jamais être modifiée.',
    });
  });

  app.delete('/api/invoices/:id', requireAuth, (_req, res) => {
    res.status(403).json({
      error: 'Sécurité NAYOpro : une facture officielle est verrouillée et ne peut jamais être supprimée.',
    });
  });

  app.post('/api/invoices/:id/dispute', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const invoice = (db.invoices || []).find((inv) => inv.id === req.params.id);
    if (!user || !invoice) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    if (invoice.clientId !== user.id && invoice.providerId !== user.providerId && user.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé.' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 400);
    if (reason.length < 4) {
      res.status(400).json({ error: 'Expliquez brièvement le motif du litige.' });
      return;
    }
    invoice.disputeFlagged = true;
    invoice.disputeReason = reason;
    invoice.disputeAt = new Date().toISOString();

    const report: ReportItem = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType: 'invoice',
      targetId: invoice.id,
      providerId: invoice.providerId,
      providerName: invoice.providerName,
      reporterName: user.name,
      reporterUserId: user.id,
      reporterMatricule: user.matricule,
      reporterPhone: user.phone,
      reportedUserName: invoice.providerName,
      reportedUserMatricule: invoice.providerMatricule,
      severity: 'urgent',
      reason: `Litige Facture ${invoice.invoiceNumber} : ${reason}`,
      status: 'Ouvert',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    recordTraceability({
      category: 'FACTURE',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: invoice.providerName,
      targetMatricule: invoice.providerMatricule,
      summary: `Litige signalé sur facture ${invoice.invoiceNumber} : ${reason}`,
      refCode: invoice.invoiceNumber,
    });
    saveDatabase();
    res.status(201).json({ invoice, report });
  });

  // DEMANDES EN ATTENTE & PING PRESTATAIRES DISPO (OUI / NON)
  app.post('/api/demands', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const demandLimit = checkPublicActionRateLimit(`demands:${ip}`, 8, 15 * 60 * 1000);
    if (!demandLimit.allowed) {
      res.setHeader('Retry-After', String(demandLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de demandes envoyées. Réessayez dans quelques minutes.' });
      return;
    }
    const db = getDb();
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const query = sanitizeText(req.body?.query, 240);
    const service = sanitizeText(req.body?.service, 100) || query || 'Service général';
    const province = sanitizeText(req.body?.province, 60) || user?.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user?.commune || 'Gombe';
    const userName = sanitizeText(req.body?.userName, 80) || user?.name || 'Visiteur NAYOpro';
    const userPhone = sanitizeText(req.body?.userPhone, 40) || user?.phone || '';
    const urgent = Boolean(req.body?.urgent);

    if (!query || query.length < 3 || normalizeKinshasaPhone(userPhone).length < 8) {
      res.status(400).json({ error: 'Indiquez votre besoin (min. 3 caractères) et un numéro WhatsApp valide.' });
      return;
    }

    const demand: WaitingDemand = {
      id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: user?.id,
      userName,
      userMatricule: user?.matricule,
      userPhone,
      query,
      service,
      province,
      commune,
      urgent,
      status: 'En attente',
      createdAt: new Date().toISOString(),
    };
    db.waitingDemands.unshift(demand);
    db.assistantMetrics.pendingDemandsCreated += 1;
    if (!Array.isArray(db.assistantMetrics.missingServiceRequests)) {
      db.assistantMetrics.missingServiceRequests = [];
    }
    const existingMissing = db.assistantMetrics.missingServiceRequests.find(
      (m) => m.label.toLowerCase() === service.toLowerCase()
    );
    if (existingMissing) {
      existingMissing.count += 1;
      existingMissing.lastCommune = commune;
      existingMissing.lastRequestedAt = demand.createdAt;
    } else if (db.assistantMetrics.missingServiceRequests.length < 500) {
      db.assistantMetrics.missingServiceRequests.unshift({
        id: `ms-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        label: service,
        count: 1,
        lastCommune: commune,
        lastRequestedAt: demand.createdAt,
        addedToCatalog: false,
      });
    }

    // Ping aux prestataires DISPO les plus proches
    const origin = getCommuneCoords(commune, province);
    const qNorm = normalizeSearchStr(service);
    const targets = db.providers
      .filter((p) => p.subscriptionStatus === 'ACTIF' && (p.dispoNow || (p.currentProvince || p.province) === province))
      .sort((a, b) => {
        const aMatch = normalizeSearchStr(`${a.profession} ${a.dispoMetier || ''}`).includes(qNorm) ? 1 : 0;
        const bMatch = normalizeSearchStr(`${b.profession} ${b.dispoMetier || ''}`).includes(qNorm) ? 1 : 0;
        if (aMatch !== bMatch) return bMatch - aMatch;
        return haversineDistanceKm(origin, getProviderCoords(a)) - haversineDistanceKm(origin, getProviderCoords(b));
      })
      .slice(0, 5);

    const broadcast: UrgentBroadcast = {
      id: `brd-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      demandId: demand.id,
      clientName: userName,
      service,
      province,
      commune,
      targetProviderIds: targets.map((t) => t.id),
      responses: [],
      createdAt: new Date().toISOString(),
    };
    db.urgentBroadcasts.unshift(broadcast);
    const demandNotif = notifyAdminClientEvent(db, {
      type: 'DEMANDE',
      title: `Nouvelle demande client : ${service}`,
      summary: `${userName} (${province} / ${commune}) : ${query.slice(0, 140)}`,
      clientName: userName,
      clientPhone: userPhone,
      commune,
      refCode: demand.id,
      targetMenu: 'assistant',
    });
    if (!saveDatabase()) {
      db.waitingDemands = db.waitingDemands.filter((d) => d.id !== demand.id);
      db.urgentBroadcasts = db.urgentBroadcasts.filter((b) => b.id !== broadcast.id);
      db.assistantMetrics.pendingDemandsCreated = Math.max(0, db.assistantMetrics.pendingDemandsCreated - 1);
      if (Array.isArray(db.adminNotifications)) {
        db.adminNotifications = db.adminNotifications.filter((n) => n.id !== demandNotif.id);
      }
      res.status(503).json({
        error: "La demande n'a pas pu être enregistrée sur le serveur. Aucune perte silencieuse : veuillez réessayer.",
      });
      return;
    }
    res.status(201).json({ demand, broadcast, pingedCount: targets.length });
  });

  // TRAÇABILITÉ APPELS NORMAUX + MODE ILLETTRÉ ANALYTICS
  app.post('/api/calls/log', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const callLimit = checkPublicActionRateLimit(`calls-log:${ip}`, 25, 10 * 60 * 1000);
    if (!callLimit.allowed) {
      res.setHeader('Retry-After', String(callLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop d’appels journalisés sur cette connexion.' });
      return;
    }
    const db = getDb();
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const targetProviderId = sanitizeText(req.body?.providerId, 60) || undefined;
    const prov = targetProviderId ? db.providers.find((p) => p.id === targetProviderId) : undefined;
    const targetName = sanitizeText(req.body?.targetName, 120) || prov?.name || 'Direction NAYOpro';
    const targetMatricule = sanitizeText(req.body?.targetMatricule, 40) || prov?.matricule || 'NAYO-PRO';
    const service = sanitizeText(req.body?.service, 120) || prov?.profession || 'Assistance';
    const sourceBlock = sanitizeText(req.body?.sourceBlock, 40) || 'site';

    const now = new Date();
    const callerName = user?.name || sanitizeText(req.body?.callerName, 80) || 'Visiteur NAYOpro';
    const callerMatricule = user?.matricule || 'VISITEUR';
    const entry = {
      id: `call-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      callerUserId: user?.id,
      callerName,
      callerMatricule,
      targetProviderId: prov?.id || targetProviderId,
      targetName,
      targetMatricule,
      service,
      sourceBlock,
      createdAt: now.toISOString(),
    };
    if (!Array.isArray(db.callLogs)) db.callLogs = [];
    db.callLogs.unshift(entry);
    if (db.callLogs.length > 500) db.callLogs = db.callLogs.slice(0, 500);

    const hhmm = `${String(now.getHours()).padStart(2, '0')}h${String(now.getMinutes()).padStart(2, '0')}`;
    recordTraceability({
      category: 'APPEL',
      actorUserId: user?.id,
      actorName: callerName,
      actorMatricule: callerMatricule,
      actorPhone: user?.phone,
      targetName,
      targetMatricule,
      province: user?.province || prov?.province,
      commune: user?.commune || prov?.commune,
      summary: `Client ${callerMatricule} a appelé ${targetName} (${targetMatricule}) à ${hhmm} pour ${service} [${sourceBlock}].`,
      refCode: targetMatricule,
    });
    saveDatabase();
    res.status(201).json({ ok: true, call: entry });
  });

  app.post('/api/analytics/assist-mode', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const event = sanitizeText(req.body?.event, 40);
    if (!db.assistantMetrics) {
      db.assistantMetrics = { totalConversations: 0, helpedCount: 0, pendingDemandsCreated: 0 };
    }
    if (event === 'voice_search') {
      db.assistantMetrics.voiceSearchCount = (db.assistantMetrics.voiceSearchCount || 0) + 1;
    } else if (event === 'photo_search') {
      db.assistantMetrics.photoSearchCount = (db.assistantMetrics.photoSearchCount || 0) + 1;
    } else if (event === 'voice_register') {
      db.assistantMetrics.voiceRegisterCount = (db.assistantMetrics.voiceRegisterCount || 0) + 1;
    } else if (event === 'ux_feedback') {
      const note = sanitizeText(req.body?.note, 300);
      if (note.length >= 3) {
        if (!Array.isArray(db.assistantMetrics.uxFeedbackNotes)) db.assistantMetrics.uxFeedbackNotes = [];
        const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
        db.assistantMetrics.uxFeedbackNotes.unshift({
          id: `ux-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          authorName: user?.name || 'Utilisateur NAYOpro',
          note,
          createdAt: new Date().toISOString(),
        });
      }
    }
    db.assistantMetrics.lastUsedAt = new Date().toISOString();
    saveDatabase();
    res.json({ ok: true, assistantMetrics: db.assistantMetrics });
  });

  app.post('/api/demands/:id/respond', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    const demand = db.waitingDemands.find((d) => d.id === req.params.id);
    if (!provider || !demand) {
      res.status(404).json({ error: 'Demande introuvable.' });
      return;
    }
    const answer = sanitizeText(req.body?.answer, 10).toUpperCase() === 'OUI' ? 'OUI' : 'NON';
    const broadcast = db.urgentBroadcasts.find((b) => b.demandId === demand.id);
    if (broadcast) {
      const existingIdx = broadcast.responses.findIndex((r) => r.providerId === provider.id);
      const entry = {
        providerId: provider.id,
        providerName: provider.name,
        providerMatricule: provider.matricule || 'NAYO-EX-0000',
        answer: answer as 'OUI' | 'NON',
        respondedAt: new Date().toISOString(),
      };
      if (existingIdx >= 0) broadcast.responses[existingIdx] = entry;
      else broadcast.responses.push(entry);
    }
    if (answer === 'OUI' && demand.status === 'En attente') {
      demand.status = 'Prise en charge';
      demand.acceptedByProviderId = provider.id;
      demand.acceptedByProviderName = provider.name;
    }
    saveDatabase();
    res.json({ demand, broadcast });
  });

  app.post('/api/material-orders', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const ordLimit = checkPublicActionRateLimit(`mat-order:${ip}`, 10, 15 * 60 * 1000);
    if (!ordLimit.allowed) {
      res.setHeader('Retry-After', String(ordLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de commandes soumises. Patientez quelques minutes.' });
      return;
    }
    const db = getDb();
    expireOutdatedSubscriptions();
    const materialId = sanitizeText(req.body?.materialId, 60);
    const material = db.materials.find((m) => m.id === materialId);
    if (!material) {
      res.status(404).json({ error: 'Matériau introuvable.' });
      return;
    }
    if (material.visible === false) {
      res.status(403).json({ error: 'Ce produit n’est plus disponible publiquement.' });
      return;
    }
    const seller = (db.providers || []).find((p) => p.id === material.sellerId);
    if (seller && seller.subscriptionStatus !== 'ACTIF') {
      res.status(409).json({
        error: 'Ce vendeur est actuellement expiré (conservé en corbeille). Ses produits ne sont plus disponibles à la commande.',
        code: 'SELLER_EXPIRED_IN_TRASH',
      });
      return;
    }
    if (material.inStock === false) {
      res.status(409).json({ error: 'Ce matériau est actuellement en rupture de stock.' });
      return;
    }
    const rawQty = Number(req.body?.quantity);
    const quantity = Number.isFinite(rawQty) ? Math.max(1, Math.min(500, Math.round(rawQty))) : 1;
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const province = sanitizeText(req.body?.province, 60) || material.province || user?.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user?.commune || 'Gombe';
    const clientName = sanitizeText(req.body?.clientName, 100) || user?.name || 'Client NAYOpro';
    const clientPhone = sanitizeText(req.body?.clientPhone, 40) || user?.phone || '';
    if (normalizeKinshasaPhone(clientPhone).length < 8) {
      res.status(400).json({ error: 'Numéro WhatsApp client valide requis pour commander.' });
      return;
    }
    const isClientPreview = Boolean(req.authUser?.isClientPreview);
    const rawOrderNumber = generateNextMatricule('CMD');
    const orderNumber = isClientPreview ? `TEST-${rawOrderNumber}` : rawOrderNumber;
    const nowIso = new Date().toISOString();

    const order = {
      id: `${isClientPreview ? 'test-ord' : 'ord'}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      orderNumber,
      clientId: user?.id,
      clientName,
      clientMatricule: user?.matricule || (isClientPreview ? 'TEST-CL-APERCU' : undefined),
      clientPhone,
      materialId: material.id,
      materialName: material.name,
      quantity,
      unitPriceCdf: material.priceCdf,
      totalCdf: quantity * material.priceCdf,
      province,
      commune,
      status: 'EN ATTENTE' as MaterialOrderStatus,
      ...(isClientPreview ? { isTestOrder: true } : {}),
      updatedAt: nowIso,
      createdAt: nowIso,
    };
    db.materialOrders.unshift(order);
    if (!isClientPreview) {
      recordTraceability({
        category: 'DEVIS',
        actorUserId: user?.id,
        actorName: clientName,
        actorMatricule: user?.matricule || orderNumber,
        actorPhone: clientPhone,
        targetName: material.supplier,
        province,
        commune,
        summary: `Commande Matériaux ${orderNumber} : ${quantity}x ${material.name} (${order.totalCdf.toLocaleString('fr-FR')} CDF).`,
        refCode: orderNumber,
      });
      const orderNotif = notifyAdminClientEvent(db, {
        type: 'COMMANDE',
        title: `Nouvelle commande ${orderNumber}`,
        summary: `${quantity}x ${material.name} (${order.totalCdf.toLocaleString('fr-FR')} CDF) — ${province} / ${commune}`,
        clientName,
        clientPhone,
        commune,
        refCode: orderNumber,
        targetMenu: 'orders-market',
      });
      if (!saveDatabase()) {
        db.materialOrders = db.materialOrders.filter((o) => o.id !== order.id);
        if (Array.isArray(db.adminNotifications)) {
          db.adminNotifications = db.adminNotifications.filter((n) => n.id !== orderNotif.id);
        }
        res.status(503).json({
          error: "La commande n'a pas pu être enregistrée sur le serveur. Aucune perte silencieuse : veuillez réessayer.",
        });
        return;
      }
    }
    res.status(201).json({
      order,
      ...(isClientPreview
        ? {
            isTestOrder: true,
            testNotice:
              'Commande simulée (TEST) en mode Aperçu Client : aucune commande réelle enregistrée, aucun paiement créé, aucune notification envoyée au prestataire.',
          }
        : {}),
    });
  });

  app.post('/api/machinery/:id/request-rent', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const machine = (db.machineryFleet || []).find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    if (machine.status === 'EN MAINTENANCE') {
      res.status(400).json({ error: 'Cet engin est actuellement en maintenance.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(401).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    const activeRentalsCount = (db.machineryRentals || []).filter(
      (r) => r.clientUserId === user.id && r.status === 'EN COURS'
    ).length;
    const pendingRequestsCount = (db.waitingDemands || []).filter(
      (d) => d.userId === user.id && d.status === 'En attente' && d.service.startsWith('Location Engin :')
    ).length;
    if (activeRentalsCount + pendingRequestsCount >= 2) {
      res.status(429).json({ error: 'Vous avez déjà 2 demandes ou locations d’engins actives.' });
      return;
    }
    const startDate = sanitizeText(req.body?.startDate, 20);
    const endDate = sanitizeText(req.body?.endDate, 20);
    const clientName = sanitizeText(req.body?.clientName, 100) || user.name || 'Client NAYOpro';
    const clientPhone = sanitizeText(req.body?.clientPhone, 40) || user.phone || '';
    const province = sanitizeText(req.body?.province, 60) || machine.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune || machine.commune;
    const notes = sanitizeText(req.body?.notes, 240) || undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
      res.status(400).json({ error: 'Dates de location invalides (YYYY-MM-DD).' });
      return;
    }
    if (normalizeKinshasaPhone(clientPhone).length < 8) {
      res.status(400).json({ error: 'Numéro WhatsApp valide requis pour réserver cet engin.' });
      return;
    }
    const hasConflict = (db.machineryRentals || []).some(
      (r) => r.machineryId === machine.id && r.status === 'EN COURS' && r.startDate <= endDate && r.endDate >= startDate
    );
    if (hasConflict) {
      res.status(409).json({ error: `Conflit de calendrier : ${machine.name} est déjà loué sur ces dates.` });
      return;
    }
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    const totalDays = Math.min(180, Math.max(1, Math.round((endMs - startMs) / 86400000) + 1));
    const rentalNumber = generateNextMatricule('LOC');
    const nowIso = new Date().toISOString();
    const demand: WaitingDemand = {
      id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: user.id,
      userName: clientName,
      userMatricule: user.matricule,
      userPhone: clientPhone,
      query: `${rentalNumber} · ${machine.name} du ${startDate} au ${endDate} (${totalDays} j · ${(totalDays * machine.pricePerDayCdf).toLocaleString('fr-FR')} CDF)${notes ? ` — ${notes}` : ''}`,
      service: `Location Engin : ${machine.name}`,
      province,
      commune,
      urgent: false,
      status: 'En attente',
      createdAt: nowIso,
    };
    if (!Array.isArray(db.waitingDemands)) db.waitingDemands = [];
    db.waitingDemands.unshift(demand);

    const rentalPreview: MachineryRental = {
      id: `loc-req-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      rentalNumber,
      machineryId: machine.id,
      machineryName: machine.name,
      clientUserId: user.id,
      clientName,
      clientMatricule: user.matricule,
      clientPhone,
      startDate,
      endDate,
      totalDays,
      totalCdf: totalDays * machine.pricePerDayCdf,
      province,
      commune,
      notes,
      status: 'EN COURS',
      createdAt: nowIso,
    };
    addAdminLog('Demande Location Engin (En attente validation)', `${rentalNumber} · ${machine.name} (${startDate} -> ${endDate})`);
    const rentNotif = notifyAdminClientEvent(db, {
      type: 'RESERVATION',
      title: `Réservation engin ${rentalNumber} (${machine.name})`,
      summary: `${clientName} demande du ${startDate} au ${endDate} (${totalDays} j · ${(totalDays * machine.pricePerDayCdf).toLocaleString('fr-FR')} CDF) à ${commune}.`,
      clientName,
      clientPhone,
      commune,
      refCode: rentalNumber,
      targetMenu: 'machinery',
    });
    if (!saveDatabase()) {
      db.waitingDemands = db.waitingDemands.filter((d) => d.id !== demand.id);
      if (Array.isArray(db.adminNotifications)) {
        db.adminNotifications = db.adminNotifications.filter((n) => n.id !== rentNotif.id);
      }
      res.status(503).json({
        error: "La réservation n'a pas pu être enregistrée sur le serveur. Aucune perte silencieuse : veuillez réessayer.",
      });
      return;
    }
    res.status(201).json({ rental: rentalPreview, pendingApproval: true, demand, machinery: machine });
  });

  app.post('/api/reviews', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const providerId = sanitizeText(req.body?.providerId, 60);
    const provider = db.providers.find((p) => p.id === providerId && p.subscriptionStatus === 'ACTIF');
    if (!provider) {
      res.status(404).json({ error: 'Prestataire actif introuvable.' });
      return;
    }
    const rating = Math.round(Number(req.body?.rating));
    const comment = sanitizeText(req.body?.comment, 500);
    if (!Number.isFinite(rating) || rating < 1 || rating > 5 || comment.length < 3) {
      res.status(400).json({ error: 'Note entre 1 et 5 étoiles et commentaire requis.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    if (provider.userId === user.id || (user.providerId && user.providerId === provider.id)) {
      res.status(403).json({ error: 'Vous ne pouvez pas publier un avis sur votre propre profil.' });
      return;
    }
    const review = {
      id: `rev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId: provider.id,
      providerName: provider.name,
      clientId: user.id,
      clientName: user.name,
      rating,
      comment,
      hidden: false,
      reported: false,
      createdAt: new Date().toISOString(),
    };
    db.reviews.unshift(review);

    const visibleReviews = db.reviews.filter((r) => r.providerId === provider.id && !r.hidden);
    provider.reviewCount = visibleReviews.length;
    provider.rating =
      visibleReviews.length > 0
        ? Math.round((visibleReviews.reduce((s, r) => s + r.rating, 0) / visibleReviews.length) * 10) / 10
        : 0;
    saveDatabase();
    res.status(201).json({ review, provider });
  });

  app.post('/api/reports', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawType = sanitizeText(req.body?.targetType, 30);
    const targetType: ReportItem['targetType'] =
      rawType === 'review' || rawType === 'conversation' || rawType === 'user' || rawType === 'ad' || rawType === 'espace' || rawType === 'invoice'
        ? (rawType as ReportItem['targetType'])
        : 'provider';
    const targetId = sanitizeText(req.body?.targetId, 60);
    const providerId = sanitizeText(req.body?.providerId, 60);
    const conversationId = sanitizeText(req.body?.conversationId, 60);
    const reportedUserIdInput = sanitizeText(req.body?.reportedUserId, 60);
    const reason = sanitizeText(req.body?.reason, 400);

    const ad = targetType === 'ad' ? db.billboardAds.find((a) => a.id === targetId) : undefined;
    const conv = conversationId ? db.conversations.find((c) => c.id === conversationId) : undefined;
    const provider = providerId
      ? db.providers.find((p) => p.id === providerId)
      : ad?.providerId
        ? db.providers.find((p) => p.id === ad.providerId)
        : conv?.partnerProviderId
          ? db.providers.find((p) => p.id === conv.partnerProviderId)
          : undefined;

    if ((!provider && !conv && !reportedUserIdInput && !ad) || reason.length < 4) {
      res.status(400).json({ error: 'Motif de signalement requis (min. 4 caractères).' });
      return;
    }

    const reporterUser = db.users.find((u) => u.id === req.authUser!.id);
    if (!reporterUser) {
      res.status(401).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }
    if (conv && req.authUser!.role !== 'ADMIN' && conv.clientUserId !== reporterUser.id && conv.partnerUserId !== reporterUser.id) {
      res.status(403).json({ error: 'Accès refusé à cette conversation.' });
      return;
    }

    let reportedUser = reportedUserIdInput ? db.users.find((u) => u.id === reportedUserIdInput) : undefined;
    if (!reportedUser && conv) {
      const otherId = conv.clientUserId === reporterUser.id ? conv.partnerUserId : conv.clientUserId;
      reportedUser = db.users.find((u) => u.id === otherId);
    }
    if (!reportedUser && ad?.linkedUserId) {
      reportedUser = db.users.find((u) => u.id === ad.linkedUserId);
    }
    if (!reportedUser && provider) {
      reportedUser = db.users.find((u) => u.id === provider.userId);
    }

    if (reportedUser?.id === reporterUser.id || (provider && provider.userId === reporterUser.id)) {
      res.status(400).json({ error: 'Vous ne pouvez pas vous signaler vous-même.' });
      return;
    }

    const resolvedTargetId = targetId || ad?.id || conv?.id || provider?.id || reportedUser?.id || '';
    const alreadyReported = db.reports.some(
      (r) =>
        r.status === 'Ouvert' &&
        r.reporterUserId === reporterUser.id &&
        r.targetType === targetType &&
        r.targetId === resolvedTargetId
    );
    if (alreadyReported) {
      res.status(409).json({ error: 'Vous avez déjà transmis un signalement ouvert pour cet élément.' });
      return;
    }

    if (targetType === 'review') {
      const rev = db.reviews.find((r) => r.id === targetId);
      if (rev) rev.reported = true;
    }
    if (conv) {
      conv.reported = true;
      conv.reportCount = (conv.reportCount || 0) + 1;
    }
    if (ad) {
      ad.reportsCount = (ad.reportsCount || 0) + 1;
    }

    const matchedReasonKeywords = detectSuspectWords(reason);
    const report: ReportItem = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType,
      targetId: resolvedTargetId,
      providerId: provider?.id || '',
      providerName: ad ? ad.title : reportedUser?.name || provider?.name || conv?.partnerName || 'Utilisateur NAYOpro',
      reporterName: reporterUser.name,
      reporterUserId: reporterUser.id,
      reporterMatricule: reporterUser.matricule || 'NAYO-CL-0000',
      reporterPhone: reporterUser.phone,
      reportedUserId: reportedUser?.id,
      reportedUserName: reportedUser?.name || provider?.name || ad?.providerName,
      reportedUserMatricule: reportedUser?.matricule || provider?.matricule || ad?.linkedClientMatricule,
      conversationId: conv?.id,
      severity:
        targetType === 'conversation' || matchedReasonKeywords.length > 0 || Boolean(conv?.hasSuspectWords)
          ? 'urgent'
          : 'normal',
      reason,
      status: 'Ouvert',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    const autoPaused = autoPauseOnThreeReports(db, {
      targetType,
      targetId: resolvedTargetId,
      reportedUser,
      provider,
      ad,
    });
    saveDatabase();
    res.status(201).json({ report, autoPaused });
  });

  // MODULE EMPLOI & STAGES (SKILLS TO JOBS — PHASE 4 SÉCURISÉ)
  app.post('/api/jobs', requireAuth, requireRole('ENTREPRISE', 'ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    let companyId = 'comp-1';
    let companyName = 'Congo Bâtiment & Négoce SARL';
    let companyProvince = 'Kinshasa';
    let companyCountry = 'RDC';

    if (user.role === 'ENTREPRISE') {
      const company = db.providers.find((p) => p.id === user.providerId);
      // Abonnement ACTIF obligatoire pour publier
      if (!company || company.subscriptionStatus !== 'ACTIF') {
        res.status(403).json({
          error: 'Abonnement entreprise ACTIF obligatoire pour publier une offre d’emploi ou de stage.',
        });
        return;
      }
      // Phase 4 : recrutement (local et international) réservé aux entreprises inscrites ET vérifiées
      if (company.verified !== true) {
        res.status(403).json({
          error: 'Seules les entreprises inscrites et vérifiées par l’Admin NAYOpro peuvent publier des offres (y compris à l’international).',
        });
        return;
      }
      companyId = company.id;
      companyName = company.name;
      companyProvince = company.province || 'Kinshasa';
      companyCountry = (company as { country?: string }).country || 'RDC';

      const jobRate = checkPublicActionRateLimit(`company-jobs:${companyId}`, 10, 24 * 60 * 60 * 1000);
      if (!jobRate.allowed) {
        res.setHeader('Retry-After', String(jobRate.retryAfterSec));
        res.status(429).json({
          code: 'QUOTA_EXCEEDED',
          error: 'Quota journalier atteint : maximum 10 offres d’emploi soumises par 24h par entreprise.',
        });
        return;
      }
      const companyJobs = (db.jobs || []).filter((j) => j.companyId === companyId);
      const pendingJobs = companyJobs.filter((j) => j.status === 'EN ATTENTE');
      if (pendingJobs.length >= 10) {
        res.status(403).json({
          code: 'QUOTA_EXCEEDED',
          error: 'Quota atteint : maximum 10 offres d’emploi en attente de validation par entreprise.',
        });
        return;
      }
      const activeOrPendingJobs = companyJobs.filter(
        (j) => j.status === 'EN ATTENTE' || j.status === 'VALIDÉE'
      );
      if (activeOrPendingJobs.length >= 30) {
        res.status(403).json({
          code: 'QUOTA_EXCEEDED',
          error: 'Quota serveur atteint : maximum 30 offres d’emploi actives ou en attente par entreprise.',
        });
        return;
      }
    }

    const title = sanitizeText(req.body?.title, 120);
    const typeRaw = sanitizeText(req.body?.type, 40) as JobOfferType;
    const validTypes: JobOfferType[] = ['Emploi CDI', 'CDD', 'Stage', 'Mission', 'Freelance'];
    const country = sanitizeText(req.body?.country, 80) || companyCountry || 'RDC';
    const isInternational = Boolean(req.body?.isInternational) || country.toUpperCase() !== 'RDC';
    const province = sanitizeText(req.body?.province, 60) || companyProvince;
    const commune = sanitizeText(req.body?.commune, 60);
    const domain = sanitizeText(req.body?.domain, 80) || 'Services & Commerce';
    const conditions = sanitizeText(req.body?.conditions, 400) || undefined;
    const salaryLabel = sanitizeText(req.body?.salaryLabel, 80) || 'À discuter';
    const rawSalaryCdf = Number(req.body?.salaryCdf);
    const salaryCdf =
      Number.isFinite(rawSalaryCdf) && rawSalaryCdf > 0
        ? Math.round(rawSalaryCdf)
        : extractCdfFromLabel(salaryLabel);
    const description = sanitizeText(req.body?.description, 1000);
    const deadline = sanitizeText(req.body?.deadline, 30);
    const positions = Math.max(1, Math.min(50, Number(req.body?.positions) || 1));
    const skillsInput = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s: unknown) => sanitizeText(s, 50)).filter(Boolean)
      : sanitizeText(req.body?.skills, 250)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);

    if (!title || !validTypes.includes(typeRaw) || !commune || !description || !deadline) {
      res.status(400).json({ error: 'Veuillez compléter tous les champs obligatoires de l’offre.' });
      return;
    }

    const parsedDeadline = Date.parse(deadline);
    if (!Number.isFinite(parsedDeadline)) {
      res.status(400).json({ error: 'Date limite invalide (format attendu AAAA-MM-JJ).' });
      return;
    }

    const job: JobOffer = {
      id: `job-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      companyId,
      companyName,
      companyLogoKey: companyName
        .split(/\s+/)
        .slice(0, 2)
        .map((w) => w[0]?.toUpperCase() || '')
        .join(''),
      title,
      type: typeRaw,
      domain,
      country,
      isInternational,
      conditions,
      province,
      commune,
      salaryCdf,
      salaryLabel: salaryLabel === 'À discuter' && salaryCdf ? `${salaryCdf.toLocaleString('fr-FR')} CDF / mois` : salaryLabel,
      description,
      skills: skillsInput.slice(0, 8),
      deadline,
      positions,
      reportCount: 0,
      // L'offre part en EN ATTENTE, l'ADMIN doit la valider avant publication
      status: 'EN ATTENTE',
      createdAt: new Date().toISOString(),
    };

    db.jobs.unshift(job);
    if (!saveDatabase()) {
      db.jobs = db.jobs.filter((j) => j.id !== job.id);
      res.status(503).json({
        error: 'Enregistrement temporairement indisponible. Votre offre n’a pas été soumise, veuillez réessayer.',
      });
      return;
    }
    res.status(201).json({
      job,
      message: "Offre soumise ! Elle est en attente de validation par l'Admin NAYOpro avant publication.",
    });
  });

  app.post('/api/jobs/:id/apply', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const job = db.jobs.find((j) => j.id === req.params.id && j.status === 'VALIDÉE');
    if (!job) {
      res.status(404).json({ error: 'Offre non trouvée ou non publiée.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte Client introuvable.' });
      return;
    }

    // Phase 4 : bloquer si l'entreprise n'est plus active/vérifiée (pour les offres rattachées)
    const owningCompany = db.providers.find((p) => p.id === job.companyId);
    if (owningCompany && (owningCompany.subscriptionStatus !== 'ACTIF' || owningCompany.verified !== true)) {
      res.status(409).json({
        error: 'Cette entreprise n’est actuellement plus active ou vérifiée. La candidature est bloquée par sécurité.',
      });
      return;
    }

    // Phase 4 : bloquer si la date limite est dépassée
    const deadlineMs = Date.parse(job.deadline);
    if (Number.isFinite(deadlineMs)) {
      // Fin de journée UTC/locale pour la date limite au format AAAA-MM-JJ
      const endOfDeadlineMs = /^\d{4}-\d{2}-\d{2}$/.test(job.deadline.trim())
        ? deadlineMs + 24 * 60 * 60 * 1000 - 1
        : deadlineMs;
      if (Date.now() > endOfDeadlineMs) {
        res.status(400).json({ error: 'La date limite de candidature pour cette offre est dépassée.' });
        return;
      }
    }

    // Phase 4 : empêcher les candidatures en double
    const alreadyApplied = db.applications.some(
      (a) => a.jobId === job.id && a.candidateUserId === user.id
    );
    if (alreadyApplied) {
      res.status(409).json({ error: 'Vous avez déjà postulé à cette offre.' });
      return;
    }

    // Phase 4 : consentement explicite obligatoire avant tout partage du CV/contact
    const consentShare = req.body?.consentShare === true;
    if (!consentShare) {
      res.status(400).json({
        error: 'Veuillez cocher votre consentement explicite avant de partager votre CV et vos coordonnées avec cette entreprise.',
      });
      return;
    }

    const fullName = sanitizeText(req.body?.fullName, 120) || user.name;
    const whatsapp = sanitizeText(req.body?.whatsapp, 40) || user.phone;
    const email = sanitizeText(req.body?.email, 160) || '';
    const province = sanitizeText(req.body?.province, 60) || user.province || job.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune;
    const skills = sanitizeText(req.body?.skills, 300);
    const presentation = sanitizeText(req.body?.presentation, 1000);
    const cvFileName = sanitizeText(req.body?.cvFileName, 120) || undefined;
    const cvDataUrlRaw = req.body?.cvDataUrl;
    const cvDataUrl = cvDataUrlRaw ? isSafeAttachmentDataUrl(cvDataUrlRaw) : undefined;

    if (cvDataUrlRaw && !cvDataUrl) {
      res.status(400).json({
        error: 'Format de CV refusé. Seuls les fichiers PDF, PNG, JPEG ou WebP de taille raisonnable sont acceptés.',
      });
      return;
    }

    if (!fullName || !whatsapp || !commune || !skills || !presentation) {
      res.status(400).json({ error: 'Veuillez renseigner votre nom, WhatsApp, ville/commune, compétences et présentation.' });
      return;
    }

    const hadJobMatricule = Boolean(user.jobMatricule);
    const prevJobMatricule = user.jobMatricule;
    const prevJobStatus = user.jobStatus;
    if (!user.jobMatricule) {
      user.jobMatricule = generateNextMatricule('CV');
      user.jobStatus = 'EN ATTENTE';
    }

    const nowIso = new Date().toISOString();
    const application = {
      id: `app-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      jobId: job.id,
      jobTitle: job.title,
      companyId: job.companyId,
      companyName: job.companyName,
      candidateUserId: user.id,
      matricule: user.jobMatricule,
      paymentStatus: user.jobStatus || ('EN ATTENTE' as const),
      fullName,
      whatsapp,
      email,
      province,
      commune,
      skills,
      presentation,
      cvFileName,
      cvDataUrl,
      consentShare: true,
      consentAt: nowIso,
      cvVisibility: 'ENTREPRISES_VERIFIEES' as const,
      status: 'Envoyée' as const,
      createdAt: nowIso,
    };
    const cvLogEntry = {
      id: `cvl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      applicationId: application.id,
      jobId: job.id,
      jobTitle: job.title,
      candidateName: fullName,
      candidateMatricule: user.jobMatricule,
      companyId: job.companyId,
      companyName: job.companyName,
      action: 'ENVOYÉ' as const,
      createdAt: nowIso,
    };
    db.applications.unshift(application);
    db.cvLogs.unshift(cvLogEntry);
    if (!saveDatabase()) {
      db.applications = db.applications.filter((a) => a.id !== application.id);
      db.cvLogs = db.cvLogs.filter((l) => l.id !== cvLogEntry.id);
      if (!hadJobMatricule) {
        user.jobMatricule = prevJobMatricule;
        user.jobStatus = prevJobStatus;
      }
      res.status(503).json({
        error: 'Enregistrement serveur impossible pour le moment. Votre candidature n’a pas été confirmée, veuillez réessayer.',
      });
      return;
    }

    recordTraceability({
      category: 'CV',
      actorUserId: user.id,
      actorName: fullName,
      actorMatricule: user.jobMatricule,
      actorPhone: whatsapp,
      targetName: job.companyName,
      province,
      commune,
      summary: `CV envoyé avec consentement explicite pour "${job.title}" (${user.jobMatricule}).`,
      refCode: user.jobMatricule,
    });

    res.status(201).json({
      application,
      user: sanitizeUser(user),
      jobMatricule: user.jobMatricule,
      message: `Candidature enregistrée avec votre Code Matricule ${user.jobMatricule} et votre consentement de partage.`,
    });
  });

  app.post('/api/applications/:id/cv-log', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const appItem = db.applications.find((a) => a.id === req.params.id);
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!appItem || !user) {
      res.status(404).json({ error: 'Candidature introuvable.' });
      return;
    }
    // Phase 4 : seule l'entreprise destinataire de la candidature ou l'Admin peut journaliser une consultation/contact
    const isAdmin = user.role === 'ADMIN';
    const isOwningCompany = user.role === 'ENTREPRISE' && Boolean(user.providerId) && appItem.companyId === user.providerId;
    if (!isAdmin && !isOwningCompany) {
      res.status(403).json({ error: 'Accès interdit : seule l’entreprise concernée ou l’Admin peut enregistrer une action sur ce CV.' });
      return;
    }
    const actionRaw = sanitizeText(req.body?.action, 20).toUpperCase();
    const action = actionRaw === 'CONTACTÉ' ? 'CONTACTÉ' : 'CONSULTÉ';
    const entry = {
      id: `cvl-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      applicationId: appItem.id,
      jobId: appItem.jobId,
      jobTitle: appItem.jobTitle,
      candidateName: appItem.fullName,
      candidateMatricule: appItem.matricule || 'NAYO-JB-0000',
      companyId: appItem.companyId,
      companyName: appItem.companyName,
      action: action as 'CONSULTÉ' | 'CONTACTÉ',
      createdAt: new Date().toISOString(),
    };
    db.cvLogs.unshift(entry);
    if (!saveDatabase()) {
      db.cvLogs = db.cvLogs.filter((l) => l.id !== entry.id);
      res.status(503).json({ error: 'Enregistrement indisponible. Action non sauvegardée.' });
      return;
    }
    recordTraceability({
      category: 'CV',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      targetName: appItem.fullName,
      targetMatricule: appItem.matricule,
      summary: `CV ${action.toLowerCase()} par ${user.name} (${appItem.jobTitle}).`,
      refCode: appItem.matricule,
    });
    res.status(201).json({ log: entry });
  });

  app.patch('/api/company/applications/:id', requireAuth, requireRole('ENTREPRISE', 'ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const appItem = db.applications.find((a) => a.id === req.params.id);
    if (!appItem) {
      res.status(404).json({ error: 'Candidature introuvable.' });
      return;
    }
    const user = db.users.find((u) => u.id === req.authUser!.id)!;
    if (user.role === 'ENTREPRISE' && appItem.companyId !== user.providerId) {
      res.status(403).json({ error: 'Accès interdit à cette candidature.' });
      return;
    }
    const status = req.body?.status === 'Acceptée' ? 'Acceptée' : req.body?.status === 'Refusée' ? 'Refusée' : null;
    if (!status) {
      res.status(400).json({ error: 'Statut invalide.' });
      return;
    }
    const prevStatus = appItem.status;
    appItem.status = status;
    if (!saveDatabase()) {
      appItem.status = prevStatus;
      res.status(503).json({ error: 'Enregistrement indisponible. Statut non modifié.' });
      return;
    }
    res.json({ application: appItem });
  });

  // BOUTON ROUGE SOS URGENCE SÉCURITÉ
  app.post('/api/sos', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }

    const reason = sanitizeText(req.body?.reason, 300) || 'Alerte SOS Sécurité déclenchée en urgence';
    const rawLat = Number(req.body?.gpsLat ?? user.gpsLat);
    const rawLng = Number(req.body?.gpsLng ?? user.gpsLng);
    const hasCoords = Number.isFinite(rawLat) && Number.isFinite(rawLng);
    const fallback = getCommuneCoords(user.currentCommune || user.commune, user.currentProvince || user.province);
    const gpsLat = hasCoords ? Number(rawLat.toFixed(6)) : fallback.lat;
    const gpsLng = hasCoords ? Number(rawLng.toFixed(6)) : fallback.lng;
    const mapsLink = `https://www.google.com/maps?q=${gpsLat},${gpsLng}`;

    const counterpartName = sanitizeText(req.body?.counterpartName, 100) || undefined;
    const counterpartMatricule = sanitizeText(req.body?.counterpartMatricule, 40) || undefined;
    const counterpartPhone = sanitizeText(req.body?.counterpartPhone, 40) || undefined;
    const service = sanitizeText(req.body?.service, 120) || undefined;
    const quoteOrInvoiceRef = sanitizeText(req.body?.quoteOrInvoiceRef, 40) || undefined;
    const conversationId = sanitizeText(req.body?.conversationId, 60) || undefined;

    let recentMessages: string[] = [];
    if (conversationId) {
      const conv = db.conversations.find((c) => c.id === conversationId);
      if (conv) {
        recentMessages = conv.messages.slice(-5).map((m) => `${m.senderName} (${m.senderMatricule}): ${m.text}`);
      }
    }

    const bodyAvenue = sanitizeText(req.body?.avenue, 100);
    const bodyParcel = sanitizeText(req.body?.parcelNumber, 40);
    if (bodyAvenue && !user.avenue) user.avenue = bodyAvenue;
    if (bodyParcel && !user.parcelNumber) user.parcelNumber = bodyParcel;

    const sosNumber = generateNextMatricule('SOS');
    const alert: SosAlert = {
      id: `sos-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      sosNumber,
      userId: user.id,
      userName: user.name,
      userMatricule: user.matricule || 'NAYO-CL-0000',
      userPhone: user.phone,
      province: user.currentProvince || user.province || 'Kinshasa',
      commune: user.currentCommune || user.commune,
      quartier: user.quartier,
      avenue: bodyAvenue || user.avenue,
      parcelNumber: bodyParcel || user.parcelNumber,
      gpsLat,
      gpsLng,
      mapsLink,
      reason,
      counterpartName,
      counterpartMatricule,
      counterpartPhone,
      service,
      quoteOrInvoiceRef,
      recentMessages,
      status: 'OUVERT',
      createdAt: new Date().toISOString(),
    };
    db.sosAlerts.unshift(alert);

    recordTraceability({
      category: 'SOS',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      actorPhone: user.phone,
      targetName: counterpartName,
      targetMatricule: counterpartMatricule,
      province: alert.province,
      commune: alert.commune,
      quartier: alert.quartier,
      avenue: alert.avenue,
      parcelNumber: alert.parcelNumber,
      gpsLat,
      gpsLng,
      summary: `ALERTE SOS ${sosNumber} — ${reason}${counterpartName ? ` (avec ${counterpartName} ${counterpartMatricule || ''})` : ''}.`,
      refCode: sosNumber,
    });

    db.reports.unshift({
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType: 'user',
      targetId: user.id,
      providerId: '',
      providerName: counterpartName || user.name,
      reporterName: user.name,
      reporterUserId: user.id,
      reporterMatricule: user.matricule,
      reporterPhone: user.phone,
      reportedUserName: counterpartName,
      reportedUserMatricule: counterpartMatricule,
      severity: 'urgent',
      reason: `SOS ${sosNumber} : ${reason}`,
      status: 'Ouvert',
      createdAt: alert.createdAt,
    });

    const sosNotif = notifyAdminClientEvent(db, {
      type: 'DEMANDE',
      title: `ALERTE SOS ${sosNumber} — ${user.name}`,
      summary: `${reason} (${alert.commune})`,
      clientName: user.name,
      clientPhone: user.phone,
      commune: alert.commune,
      refCode: sosNumber,
      targetMenu: 'demandes-photo',
    });

    if (!saveDatabase()) {
      db.sosAlerts = db.sosAlerts.filter((s) => s.id !== alert.id);
      if (Array.isArray(db.adminNotifications)) {
        db.adminNotifications = db.adminNotifications.filter((n) => n.id !== sosNotif.id);
      }
      res.status(503).json({
        error: "L'alerte SOS n'a pas pu être enregistrée sur le serveur. Contactez immédiatement les secours / le support.",
      });
      return;
    }
    res.status(201).json({
      alert,
      whatsappShareText: `URGENCE SOS NAYOpro (${sosNumber}) — Je suis ${user.name} (${user.matricule || ''}) à ${alert.commune}${alert.quartier ? `, Q/${alert.quartier}` : ''}${alert.avenue ? `, Av. ${alert.avenue}` : ''}${alert.parcelNumber ? ` N°${alert.parcelNumber}` : ''}. Position exacte : ${mapsLink}${counterpartName ? `. En intervention avec ${counterpartName} (${counterpartMatricule || ''} · ${counterpartPhone || ''})` : ''}.`,
    });
  });

  // Portfolio Skills to Jobs (Jeunes & Candidats — strictement rattaché au compte connecté)
  app.get('/api/portfolio', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const entries = db.portfolio.filter((p) => p.userId === userId);
    res.json({ entries });
  });

  app.post('/api/portfolio', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const allowedKinds = ['Compétence', 'Réalisation', 'Formation', 'Mission'] as const;
    const kind = req.body?.kind;
    if (!allowedKinds.includes(kind)) {
      res.status(400).json({ error: 'Type de portfolio invalide.' });
      return;
    }
    const title = sanitizeText(req.body?.title, 140);
    const detail = sanitizeText(req.body?.detail, 400);
    const yearOrDuration = sanitizeText(req.body?.yearOrDuration, 50) || '2026';
    if (!title || !detail) {
      res.status(400).json({ error: 'Titre et description requis.' });
      return;
    }
    const entry = {
      id: `port-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: req.authUser!.id,
      kind,
      title,
      detail,
      yearOrDuration,
      createdAt: new Date().toISOString(),
    };
    db.portfolio.unshift(entry);
    saveDatabase();
    res.status(201).json({ entry });
  });

  app.delete('/api/portfolio/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const userId = req.authUser!.id;
    const idx = db.portfolio.findIndex((p) => p.id === req.params.id && p.userId === userId);
    if (idx === -1) {
      res.status(404).json({ error: 'Élément introuvable.' });
      return;
    }
    db.portfolio.splice(idx, 1);
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/pawapay/initiate', requireAuth, (_req: AuthenticatedRequest, res) => {
    res.status(503).json({
      ok: false,
      unavailable: true,
      disabled: true,
      message:
        "PawaPay automatique est désactivé jusqu'à l'activation d'une intégration serveur vérifiée. Utilisez le paiement manuel par référence (validation Admin).",
    });
  });
}
