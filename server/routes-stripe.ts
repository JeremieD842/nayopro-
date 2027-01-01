import crypto from 'node:crypto';
import Stripe from 'stripe';
import type { Express, Request, Response } from 'express';
import {
  computeStripePlanPricing,
  normalizeStripeAccountCategory,
  normalizeStripeCurrency,
  normalizeStripePlanId,
  STRIPE_SUBSCRIPTION_PLANS,
  type StripeCardCurrency,
  type StripePlanId,
} from '../shared/stripePricing.ts';
import type {
  AccountCategory,
  ExpertProfile,
  PaiementRecu,
  SubscriptionCategoryCode,
  SubscriptionPayment,
  UserAccount,
} from '../src/types.ts';
import {
  firestoreCommitWithServiceAccount,
  firestoreGetDocumentWithServiceAccount,
  firestoreRunStructuredQueryWithServiceAccount,
  hasFirebaseServiceAccountConfigured,
} from './firebaseServiceAccount.ts';
import { firestoreValueToJs, jsToFirestoreValue } from './r32SettingsFirestore.ts';
import {
  type AuthenticatedRequest,
  notifyAdminClientEvent,
  PORT,
  readServerFirebaseConfig,
  requireAuth,
  resolveTrustedPublicOrigin,
  sanitizeText,
  triggerAutomaticBackup,
} from './serverContext.ts';
import {
  addAdminLog,
  getDb,
  recordAccountActivationLog,
  recordTraceability,
  sanitizeUser,
  saveDatabase,
  syncLinkedClientExpertRecords,
} from './store.ts';

function getStripeSecretKey(): string {
  return process.env.STRIPE_SECRET_KEY?.trim() || '';
}

function getStripeWebhookSecret(): string {
  return process.env.STRIPE_WEBHOOK_SECRET?.trim() || '';
}

function createStripeClient(): Stripe | null {
  const key = getStripeSecretKey();
  if (!key) return null;
  return new Stripe(key);
}

function resolveOriginForCheckout(req: Request): string {
  const trusted = resolveTrustedPublicOrigin(req);
  if (trusted) return trusted;
  const host = String(req.headers.host || '').toLowerCase();
  if (host.startsWith('localhost:') || host.startsWith('127.0.0.1:')) {
    return `http://${host}`;
  }
  if (process.env.NODE_ENV !== 'production') {
    return `http://localhost:${PORT}`;
  }
  return '';
}

function toFirestoreFieldsMap(obj: Record<string, unknown>): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    const converted = jsToFirestoreValue(v);
    if (converted !== undefined) {
      fields[k] = converted;
    }
  }
  return fields;
}

function buildStripeDeterministicIds(sessionId: string): {
  paymentId: string;
  recuId: string;
  receiptCode: string;
} {
  const hash = crypto.createHash('sha256').update(sessionId).digest('hex').slice(0, 20);
  return {
    paymentId: `abo-stripe-${hash}`,
    recuId: `recu-stripe-${hash}`,
    receiptCode: `NAYO-STR-${hash.slice(0, 8).toUpperCase()}`,
  };
}

const fulfilledSessionsInMemory = new Map<
  string,
  {
    activatedAt: string;
    expiresAt: string;
    receiptCode: string;
    paymentId: string;
  }
>();

interface FulfillStripeResult {
  alreadyProcessed: boolean;
  activatedAt: string;
  expiresAt: string;
  planId: StripePlanId;
  currency: StripeCardCurrency;
  unitAmountCents: number;
  formattedAmount: string;
  amountCdf: number;
  receiptCode: string;
  paymentId: string;
  user: UserAccount | null;
  provider: ExpertProfile | null;
}

async function syncStripeActivationToFirestore(params: {
  payment: SubscriptionPayment;
  paiementRecu: PaiementRecu;
  userId: string;
  providerId?: string;
  accountCategory: AccountCategory;
  categoryCode: SubscriptionCategoryCode;
  startIso: string;
  endIso: string;
  sessionId: string;
  paymentIntentId: string;
  currency: StripeCardCurrency;
  unitAmountCents: number;
}): Promise<void> {
  const fbCfg = readServerFirebaseConfig();
  if (!fbCfg || !hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    return;
  }

  const {
    payment,
    paiementRecu,
    userId,
    providerId,
    accountCategory,
    categoryCode,
    startIso,
    endIso,
    sessionId,
    paymentIntentId,
    currency,
    unitAmountCents,
  } = params;

  const writes: Array<Record<string, unknown>> = [];
  const docBase = `projects/${fbCfg.projectId}/databases/${fbCfg.databaseId}/documents`;

  const aboFields = toFirestoreFieldsMap({
    id: payment.id,
    userId,
    accountUserId: userId,
    providerId: providerId || userId,
    expertId: providerId || userId,
    matricule: payment.matricule || '',
    providerName: payment.providerName,
    nomExpert: payment.providerName,
    accountType: payment.accountType,
    accountCategory,
    categoryCode,
    categoryLabel: payment.categoryLabel || '',
    durationDays: payment.durationDays || 7,
    operator: 'Carte Bancaire (Stripe)',
    operateur: 'Carte Bancaire (Stripe)',
    amountCdf: payment.amountCdf,
    montant: payment.amountCdf,
    expectedAmountCdf: payment.amountCdf,
    paidAmountCdf: payment.amountCdf,
    currency,
    paidAmount: Number((unitAmountCents / 100).toFixed(2)),
    stripeAmountCents: unitAmountCents,
    stripeSessionId: sessionId,
    stripePaymentIntentId: paymentIntentId,
    transactionRef: payment.transactionRef,
    referenceTransaction: payment.transactionRef,
    verificationStatus: 'CORRECT',
    verificationCheckSummary: `Paiement carte Stripe confirmé (${(unitAmountCents / 100).toFixed(2)} ${currency})`,
    status: 'Validé',
    statut: 'valide',
    receiptCode: payment.receiptCode,
    validatedAt: startIso,
    expiresAt: endIso,
    createdAtIso: payment.createdAt,
    dateSoumission: payment.createdAt,
    updatedAtIso: startIso,
    submissionMode: 'STRIPE_CHECKOUT',
  });
  writes.push({
    update: {
      name: `${docBase}/abonnements/${encodeURIComponent(payment.id)}`,
      fields: aboFields,
    },
  });

  const recuFields = toFirestoreFieldsMap({
    ...paiementRecu,
    stripeSessionId: sessionId,
    stripePaymentIntentId: paymentIntentId,
    stripeCurrency: currency,
    stripeAmountCents: unitAmountCents,
    updatedAtIso: startIso,
  });
  writes.push({
    update: {
      name: `${docBase}/paiements_recus/${encodeURIComponent(paiementRecu.id)}`,
      fields: recuFields,
    },
  });

  const activationPatch = {
    subscriptionStatus: 'ACTIF',
    subscriptionCategory: categoryCode,
    subscriptionStartAt: startIso,
    subscriptionEndAt: endIso,
    activationSource: 'AUTO_PAIEMENT',
    activatedAt: startIso,
    activatedBy: 'Stripe Checkout (Carte USD/EUR)',
    dispoNow: true,
    updatedAtIso: startIso,
  };
  const patchFields = toFirestoreFieldsMap(activationPatch);
  const patchMask = { fieldPaths: Object.keys(patchFields) };

  const targetCollectionsToCheck: Array<{ col: string; docId: string }> = [];
  if (userId) {
    targetCollectionsToCheck.push({ col: 'users', docId: userId });
    targetCollectionsToCheck.push({ col: 'utilisateurs', docId: userId });
  }
  if (providerId) {
    targetCollectionsToCheck.push(
      { col: 'experts', docId: providerId },
      { col: 'entreprises', docId: providerId },
      { col: 'vendeurs', docId: providerId },
      { col: 'fournisseurs', docId: providerId }
    );
  }

  const seenPaths = new Set<string>();
  const existenceChecks = await Promise.allSettled(
    targetCollectionsToCheck.map(async (target) => {
      const check = await firestoreGetDocumentWithServiceAccount({
        projectId: fbCfg.projectId,
        databaseId: fbCfg.databaseId,
        collectionId: target.col,
        documentId: target.docId,
        timeoutMs: 4500,
      });
      return { target, exists: check.ok && check.exists };
    })
  );

  for (const res of existenceChecks) {
    if (res.status === 'fulfilled' && res.value.exists) {
      const fullPath = `${docBase}/${res.value.target.col}/${encodeURIComponent(res.value.target.docId)}`;
      if (!seenPaths.has(fullPath)) {
        seenPaths.add(fullPath);
        writes.push({
          update: { name: fullPath, fields: patchFields },
          updateMask: patchMask,
        });
      }
    }
  }

  // Fallback si providerId inconnu lors d'un appel stateless Vercel : recherche ciblée par userId
  if (!providerId && userId) {
    for (const col of ['experts', 'entreprises', 'vendeurs', 'fournisseurs']) {
      const qRes = await firestoreRunStructuredQueryWithServiceAccount({
        projectId: fbCfg.projectId,
        databaseId: fbCfg.databaseId,
        collectionId: col,
        fieldPath: 'userId',
        value: userId,
        limit: 5,
        timeoutMs: 4500,
      }).catch(() => null);
      if (qRes?.ok && Array.isArray(qRes.documents)) {
        for (const d of qRes.documents) {
          if (d?.name && !seenPaths.has(d.name)) {
            seenPaths.add(d.name);
            writes.push({
              update: { name: d.name, fields: patchFields },
              updateMask: patchMask,
            });
          }
        }
      }
    }
  }

  await firestoreCommitWithServiceAccount({
    projectId: fbCfg.projectId,
    databaseId: fbCfg.databaseId,
    writes,
    timeoutMs: 7000,
  });
}

async function fulfillStripeCheckoutSession(
  session: Stripe.Checkout.Session,
  sourceTag: 'stripe_webhook' | 'stripe_return_verify'
): Promise<FulfillStripeResult> {
  const metadata = session.metadata || {};
  const sessionId = session.id;
  const { paymentId, recuId, receiptCode } = buildStripeDeterministicIds(sessionId);

  const planId = normalizeStripePlanId(metadata.planId) || '1S';
  const planMeta = STRIPE_SUBSCRIPTION_PLANS[planId];
  const currency =
    normalizeStripeCurrency(metadata.currency) ||
    normalizeStripeCurrency(session.currency) ||
    'USD';
  const accountCategory = normalizeStripeAccountCategory(metadata.accountCategory);
  const userId = sanitizeText(metadata.userId || session.client_reference_id, 128);
  const providerIdFromMeta = sanitizeText(metadata.providerId, 128);
  const amountCdf = Math.max(0, Math.round(Number(metadata.amountCdf) || 0));
  const unitAmountCents = Math.max(
    50,
    Math.round(Number(session.amount_total ?? metadata.unitAmountCents) || 50)
  );
  const formattedAmount =
    currency === 'EUR'
      ? `${(unitAmountCents / 100).toFixed(2)} EUR`
      : `$${(unitAmountCents / 100).toFixed(2)} USD`;

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id || sessionId;

  const db = getDb();
  const user = db.users.find((u) => u.id === userId) || null;
  const resolvedProviderId = user?.providerId || providerIdFromMeta || '';
  const provider = resolvedProviderId
    ? db.providers.find((p) => p.id === resolvedProviderId) || null
    : null;

  // Idempotence mémoire + base locale
  const inMem = fulfilledSessionsInMemory.get(sessionId);
  const existingLocalPayment = db.payments.find(
    (p) => (p.id === paymentId || p.stripeSessionId === sessionId) && p.status === 'Validé'
  );
  if (inMem || existingLocalPayment) {
    return {
      alreadyProcessed: true,
      activatedAt: existingLocalPayment?.validatedAt || inMem?.activatedAt || new Date().toISOString(),
      expiresAt: existingLocalPayment?.expiresAt || inMem?.expiresAt || new Date().toISOString(),
      planId,
      currency,
      unitAmountCents,
      formattedAmount,
      amountCdf: existingLocalPayment?.amountCdf || amountCdf,
      receiptCode: existingLocalPayment?.receiptCode || receiptCode,
      paymentId,
      user: user ? sanitizeUser(user) : null,
      provider,
    };
  }

  // Idempotence Firestore (protège contre les redémarrages ou invocations serverless concurrentes)
  const fbCfg = readServerFirebaseConfig();
  if (fbCfg && hasFirebaseServiceAccountConfigured(fbCfg.projectId)) {
    const existingRemote = await firestoreGetDocumentWithServiceAccount({
      projectId: fbCfg.projectId,
      databaseId: fbCfg.databaseId,
      collectionId: 'abonnements',
      documentId: paymentId,
      timeoutMs: 4500,
    }).catch(() => null);

    if (existingRemote?.ok && existingRemote.exists && existingRemote.document?.fields) {
      const remoteStatus = String(
        firestoreValueToJs(existingRemote.document.fields.status) || ''
      );
      const remoteExpiresAt = String(
        firestoreValueToJs(existingRemote.document.fields.expiresAt) || ''
      );
      const remoteValidatedAt = String(
        firestoreValueToJs(existingRemote.document.fields.validatedAt) || new Date().toISOString()
      );
      if (remoteStatus === 'Validé' && remoteExpiresAt) {
        if (user) {
          user.subscriptionStatus = 'ACTIF';
          user.subscriptionCategory = planMeta.categoryCode;
          user.subscriptionStartAt = remoteValidatedAt;
          user.subscriptionEndAt = remoteExpiresAt;
          user.activationSource = 'AUTO_PAIEMENT';
          user.activatedAt = remoteValidatedAt;
          user.activatedBy = 'Stripe Checkout (Carte USD/EUR)';
        }
        if (provider) {
          provider.subscriptionStatus = 'ACTIF';
          provider.subscriptionCategory = planMeta.categoryCode;
          provider.subscriptionStartAt = remoteValidatedAt;
          provider.subscriptionEndAt = remoteExpiresAt;
          provider.activationSource = 'AUTO_PAIEMENT';
          provider.activatedAt = remoteValidatedAt;
          provider.activatedBy = 'Stripe Checkout (Carte USD/EUR)';
          provider.dispoNow = true;
        }
        if (user || provider) {
          syncLinkedClientExpertRecords(db, {
            userId: user?.id,
            providerId: provider?.id,
            forceSubscriptionFromProvider: Boolean(provider),
          });
          saveDatabase();
        }
        fulfilledSessionsInMemory.set(sessionId, {
          activatedAt: remoteValidatedAt,
          expiresAt: remoteExpiresAt,
          receiptCode,
          paymentId,
        });
        return {
          alreadyProcessed: true,
          activatedAt: remoteValidatedAt,
          expiresAt: remoteExpiresAt,
          planId,
          currency,
          unitAmountCents,
          formattedAmount,
          amountCdf,
          receiptCode,
          paymentId,
          user: user ? sanitizeUser(user) : null,
          provider,
        };
      }
    }
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const currentEndCandidates = [
    provider?.subscriptionStatus === 'ACTIF' && provider?.subscriptionEndAt
      ? Date.parse(provider.subscriptionEndAt)
      : 0,
    user?.subscriptionStatus === 'ACTIF' && user?.subscriptionEndAt
      ? Date.parse(user.subscriptionEndAt)
      : 0,
  ].filter((ms) => Number.isFinite(ms) && ms > nowMs);
  const baseMs = currentEndCandidates.length > 0 ? Math.max(...currentEndCandidates) : nowMs;
  const endIso = new Date(baseMs + planMeta.durationHours * 3600 * 1000).toISOString();

  const memberName =
    provider?.name ||
    user?.name ||
    sanitizeText(metadata.userName, 120) ||
    sanitizeText(session.customer_details?.name, 120) ||
    'Membre Diaspora';
  const memberPhone = provider?.phone || user?.phone || sanitizeText(metadata.userPhone, 40) || '';
  const memberMatricule =
    provider?.matricule || user?.matricule || sanitizeText(metadata.matricule, 60) || undefined;
  const accountType =
    user?.role === 'ENTREPRISE'
      ? 'ENTREPRISE'
      : user?.role === 'PRESTATAIRE' || provider
        ? 'PRESTATAIRE'
        : 'CLIENT';

  if (user) {
    user.suspended = false;
    user.subscriptionStatus = 'ACTIF';
    user.subscriptionCategory = planMeta.categoryCode;
    user.subscriptionStartAt = nowIso;
    user.subscriptionEndAt = endIso;
    user.activationSource = 'AUTO_PAIEMENT';
    user.activatedAt = nowIso;
    user.activatedBy = 'Stripe Checkout (Carte USD/EUR)';
    if (user.jobMatricule) {
      user.jobStatus = 'ACTIF';
    }
  }

  if (provider) {
    provider.subscriptionStatus = 'ACTIF';
    provider.subscriptionCategory = planMeta.categoryCode;
    provider.subscriptionStartAt = nowIso;
    provider.subscriptionEndAt = endIso;
    provider.subscriptionRejectionReason = undefined;
    provider.activationSource = 'AUTO_PAIEMENT';
    provider.activatedAt = nowIso;
    provider.activatedBy = 'Stripe Checkout (Carte USD/EUR)';
    provider.dispoNow = true;
  }

  const paymentRecord: SubscriptionPayment = {
    id: paymentId,
    providerId: provider?.id || resolvedProviderId || userId,
    userId,
    accountUserId: userId,
    matricule: memberMatricule,
    providerName: memberName,
    nomExpert: memberName,
    accountType,
    accountCategory,
    categoryCode: planMeta.categoryCode,
    categoryLabel: planMeta.label,
    durationDays: planMeta.durationDays,
    operator: 'Carte Bancaire (Stripe)',
    operateur: 'Carte Bancaire (Stripe)',
    amountCdf,
    expectedAmountCdf: amountCdf,
    paidAmountCdf: amountCdf,
    payerPhone: memberPhone,
    currency,
    paidAmount: Number((unitAmountCents / 100).toFixed(2)),
    transactionRef: paymentIntentId,
    referenceTransaction: paymentIntentId,
    stripeSessionId: sessionId,
    stripePaymentIntentId: paymentIntentId,
    verificationStatus: 'CORRECT',
    verificationCheckSummary: `Paiement carte Stripe confirmé (${formattedAmount}) · ${planMeta.shortLabel}`,
    status: 'Validé',
    statut: 'valide',
    receiptCode,
    createdAt: nowIso,
    dateSoumission: nowIso,
    validatedAt: nowIso,
    expiresAt: endIso,
    submissionMode: 'STRIPE_CHECKOUT',
  };

  const paiementRecu: PaiementRecu = {
    id: recuId,
    operator: 'Carte Bancaire (Stripe)',
    operateur: 'Carte Bancaire (Stripe)',
    transactionRef: paymentIntentId,
    referenceTransaction: paymentIntentId,
    amountCdf,
    montant: amountCdf,
    senderPhone: memberPhone,
    numeroPayeur: memberPhone,
    telephonePaiement: memberPhone,
    senderName: memberName,
    nomExpert: memberName,
    expertId: provider?.id || resolvedProviderId || userId,
    abonnementId: paymentId,
    matchedAbonnementId: paymentId,
    receivedAtIso: nowIso,
    dateValidation: nowIso,
    source: sourceTag,
    createdAt: nowIso,
    rawSmsText: `Stripe Checkout ${formattedAmount} (${planMeta.label}) — Session ${sessionId}`,
  };

  if (!Array.isArray(db.payments)) db.payments = [];
  if (!Array.isArray(db.paiementsRecus)) db.paiementsRecus = [];
  db.payments.unshift(paymentRecord);
  db.paiementsRecus.unshift(paiementRecu);

  if (user || provider) {
    syncLinkedClientExpertRecords(db, {
      userId: user?.id,
      providerId: provider?.id,
      forceSubscriptionFromProvider: Boolean(provider),
    });
  }

  recordAccountActivationLog({
    targetUserId: userId,
    targetProviderId: provider?.id || resolvedProviderId || undefined,
    targetName: memberName,
    targetCategory: accountCategory,
    source: 'AUTO_PAIEMENT',
    actorName: 'Stripe Checkout (Carte USD/EUR)',
    reference: paymentIntentId,
    note: `${formattedAmount} · ${planMeta.shortLabel}`,
  });

  addAdminLog(
    'Activation Abonnement Carte Stripe',
    `${memberName} — ${formattedAmount} · ${planMeta.label} (${sourceTag})`,
    'Stripe Webhook',
    'stripe'
  );

  recordTraceability({
    category: 'ABONNEMENT',
    actorName: memberName,
    actorMatricule: memberMatricule,
    targetName: memberName,
    targetMatricule: memberMatricule,
    summary: `Paiement carte Stripe confirmé (${formattedAmount}) pour ${planMeta.shortLabel}. Compte activé jusqu'au ${endIso.slice(0, 10)}.`,
    refCode: receiptCode,
  });

  notifyAdminClientEvent(db, {
    type: 'ABONNEMENT',
    dedupeKey: `stripe-paid-${sessionId}`,
    title: `Paiement Stripe reçu (${formattedAmount})`,
    summary: `${memberName} a activé ${planMeta.shortLabel} par carte bancaire.`,
    clientName: memberName,
    clientPhone: memberPhone || undefined,
    refCode: receiptCode,
    targetMenu: 'members',
  });

  saveDatabase();
  triggerAutomaticBackup('AUTO_PAIEMENT');

  fulfilledSessionsInMemory.set(sessionId, {
    activatedAt: nowIso,
    expiresAt: endIso,
    receiptCode,
    paymentId,
  });

  await syncStripeActivationToFirestore({
    payment: paymentRecord,
    paiementRecu,
    userId,
    providerId: provider?.id || resolvedProviderId || undefined,
    accountCategory,
    categoryCode: planMeta.categoryCode,
    startIso: nowIso,
    endIso,
    sessionId,
    paymentIntentId,
    currency,
    unitAmountCents,
  }).catch((err) => {
    console.warn('[Stripe] Synchro Firestore post-paiement avertissement:', err);
  });

  return {
    alreadyProcessed: false,
    activatedAt: nowIso,
    expiresAt: endIso,
    planId,
    currency,
    unitAmountCents,
    formattedAmount,
    amountCdf,
    receiptCode,
    paymentId,
    user: user ? sanitizeUser(user) : null,
    provider,
  };
}

export function registerStripeRoutes(app: Express): void {
  // Statut de disponibilité Stripe (aucun secret exposé)
  app.get('/api/stripe/config', (_req: Request, res: Response) => {
    res.json({
      configured: Boolean(getStripeSecretKey()),
      webhookConfigured: Boolean(getStripeWebhookSecret()),
      currencies: ['USD', 'EUR'],
      minUnitAmountCents: 50,
    });
  });

  // Création d'une session Stripe Checkout pour l'abonnement diaspora en USD ou EUR
  app.post('/api/stripe/create-checkout-session', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const stripe = createStripeClient();
    if (!stripe) {
      res.status(503).json({
        error:
          "Le paiement par carte Stripe n'est pas encore configuré sur ce serveur (STRIPE_SECRET_KEY manquante).",
        code: 'STRIPE_NOT_CONFIGURED',
      });
      return;
    }

    const planId = normalizeStripePlanId(req.body?.planId);
    if (!planId) {
      res.status(400).json({ error: 'Durée d’abonnement invalide (1J, 4J, 1S ou 1M requis).' });
      return;
    }

    const currency = normalizeStripeCurrency(req.body?.currency);
    if (!currency) {
      res.status(400).json({ error: 'Devise carte invalide : choisissez USD ($) ou EUR (€).' });
      return;
    }

    const origin = resolveOriginForCheckout(req);
    if (!origin) {
      res.status(400).json({ error: 'Origine publique non reconnue pour le retour Stripe.' });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id) || null;
    const provider = user?.providerId
      ? db.providers.find((p) => p.id === user.providerId) || null
      : null;

    const resolvedCategory = provider?.accountCategory
      ? normalizeStripeAccountCategory(provider.accountCategory)
      : user?.role === 'ENTREPRISE' || req.authUser?.role === 'ENTREPRISE'
        ? 'ENTREPRISE'
        : normalizeStripeAccountCategory(req.body?.accountCategory);

    const pricing = computeStripePlanPricing({
      accountCategory: resolvedCategory,
      planId,
      currency,
      rates: db.exchangeRates,
    });

    const userId = user?.id || req.authUser!.id;
    const customerEmail =
      user?.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user.email)
        ? user.email
        : req.authUser?.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(req.authUser.email)
          ? req.authUser.email
          : undefined;

    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        allowed_payment_method_types: ['card'],
        client_reference_id: userId,
        ...(customerEmail ? { customer_email: customerEmail } : {}),
        line_items: [
          {
            price_data: {
              currency: pricing.currency.toLowerCase(),
              unit_amount: pricing.unitAmountCents,
              product_data: {
                name: `NAYO PRO — ${pricing.plan.label}`,
                description: `Profil ${pricing.accountCategory} · Activation immédiate ${pricing.plan.durationHours}h (${pricing.amountCdf.toLocaleString('fr-FR')} CDF)`,
              },
            },
            quantity: 1,
          },
        ],
        metadata: {
          userId,
          providerId: provider?.id || user?.providerId || '',
          accountCategory: pricing.accountCategory,
          planId: pricing.plan.id,
          durationHours: String(pricing.plan.durationHours),
          durationDays: String(pricing.plan.durationDays),
          categoryCode: pricing.plan.categoryCode,
          amountCdf: String(pricing.amountCdf),
          currency: pricing.currency,
          unitAmountCents: String(pricing.unitAmountCents),
          userName: sanitizeText(provider?.name || user?.name || '', 120),
          userPhone: sanitizeText(provider?.phone || user?.phone || '', 40),
          matricule: sanitizeText(provider?.matricule || user?.matricule || '', 60),
        },
        success_url: `${origin}/paiement-stripe?status=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/paiement-stripe?status=cancel&plan=${encodeURIComponent(pricing.plan.id)}&currency=${encodeURIComponent(pricing.currency)}`,
      });

      if (!session.url) {
        res.status(502).json({ error: 'Stripe n’a pas renvoyé d’URL de paiement.' });
        return;
      }

      res.json({
        ok: true,
        url: session.url,
        sessionId: session.id,
        currency: pricing.currency,
        unitAmountCents: pricing.unitAmountCents,
        formattedAmount: pricing.formattedAmount,
        amountCdf: pricing.amountCdf,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur Stripe Checkout.';
      console.error('[Stripe] Erreur création session Checkout:', msg);
      res.status(502).json({
        error: 'Impossible d’ouvrir la page de paiement Stripe pour le moment. Réessayez dans un instant.',
      });
    }
  });

  // Vérification sécurisée du statut de session après redirection retour
  app.get('/api/stripe/session-status', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const stripe = createStripeClient();
    if (!stripe) {
      res.status(503).json({ error: 'Stripe non configuré sur le serveur.' });
      return;
    }

    const sessionId = sanitizeText(req.query.session_id, 180);
    if (!sessionId || !/^cs_[a-zA-Z0-9_]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Identifiant de session Stripe invalide.' });
      return;
    }

    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const sessionOwnerId = sanitizeText(
        session.metadata?.userId || session.client_reference_id,
        128
      );
      if (
        sessionOwnerId &&
        sessionOwnerId !== req.authUser!.id &&
        req.authUser!.role !== 'ADMIN'
      ) {
        res.status(403).json({ error: 'Accès non autorisé à cette session de paiement.' });
        return;
      }

      if (session.payment_status === 'paid') {
        const fulfilled = await fulfillStripeCheckoutSession(session, 'stripe_return_verify');
        res.json({
          ok: true,
          status: 'paid',
          activated: true,
          alreadyProcessed: fulfilled.alreadyProcessed,
          sessionId: session.id,
          planId: fulfilled.planId,
          planLabel: STRIPE_SUBSCRIPTION_PLANS[fulfilled.planId].label,
          currency: fulfilled.currency,
          formattedAmount: fulfilled.formattedAmount,
          amountCdf: fulfilled.amountCdf,
          activatedAt: fulfilled.activatedAt,
          expiresAt: fulfilled.expiresAt,
          receiptCode: fulfilled.receiptCode,
          user: fulfilled.user,
          provider: fulfilled.provider,
        });
        return;
      }

      res.json({
        ok: true,
        status: session.status === 'expired' ? 'expired' : 'unpaid',
        activated: false,
        sessionId: session.id,
        planId: normalizeStripePlanId(session.metadata?.planId) || '1S',
        currency: normalizeStripeCurrency(session.metadata?.currency || session.currency) || 'USD',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur lecture session Stripe.';
      console.warn('[Stripe] Erreur vérification session:', msg);
      res.status(404).json({ error: 'Session de paiement introuvable ou expirée.' });
    }
  });

  // Webhook Stripe officiel (corps brut vérifié par signature HMAC STRIPE_WEBHOOK_SECRET)
  app.post('/api/stripe/webhook', async (req: Request, res: Response) => {
    const stripe = createStripeClient();
    const webhookSecret = getStripeWebhookSecret();
    if (!stripe || !webhookSecret) {
      res.status(503).json({
        error: 'Webhook Stripe non configuré (STRIPE_SECRET_KEY ou STRIPE_WEBHOOK_SECRET manquant).',
      });
      return;
    }

    const sigHeader = req.headers['stripe-signature'];
    const signature = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;
    if (!signature || typeof signature !== 'string') {
      res.status(400).json({ error: 'En-tête stripe-signature manquant.' });
      return;
    }

    const reqWithRaw = req as Request & { rawBody?: Buffer };
    const rawBody = Buffer.isBuffer(reqWithRaw.rawBody)
      ? reqWithRaw.rawBody
      : Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Signature webhook invalide';
      console.warn('[Stripe Webhook] Signature rejetée:', msg);
      res.status(400).json({ error: `Signature webhook Stripe invalide.` });
      return;
    }

    try {
      if (
        event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded'
      ) {
        const session = event.data.object as Stripe.Checkout.Session;
        if (session.payment_status === 'paid') {
          await fulfillStripeCheckoutSession(session, 'stripe_webhook');
        }
      } else if (
        event.type === 'checkout.session.async_payment_failed' ||
        event.type === 'checkout.session.expired'
      ) {
        const session = event.data.object as Stripe.Checkout.Session;
        const memberName = sanitizeText(session.metadata?.userName, 120) || 'Membre';
        addAdminLog(
          'Paiement Carte Stripe non finalisé',
          `${memberName} (${event.type})`,
          'Stripe Webhook',
          'stripe'
        );
        saveDatabase();
      }

      res.json({ received: true });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur traitement webhook Stripe.';
      console.error('[Stripe Webhook] Erreur traitement événement:', msg);
      res.status(500).json({ error: 'Erreur interne traitement webhook Stripe.' });
    }
  });
}
