import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express } from 'express';
import { BRAND_INFO } from '../src/data/kinshasaData.ts';
import { normalizeKinshasaPhone } from '../src/lib/geo.ts';
import { validateStrictPhone } from '../shared/phoneValidation.ts';
import {
  acquirePaymentRefLock,
  findPaymentRefAcrossCollections,
  releasePaymentRefLock,
} from '../shared/paymentValidation.ts';
import {
  SUBSCRIPTION_CATEGORIES,
  convertFromCdf,
  formatDateTimeExactCongo,
  getSubscriptionPriceForCategory,
  isSameNormalizedPhone,
  normalizePhoneDigits,
  normalizeRefKey,
  resolveSubscriptionConfig,
  sanitizePaymentNumbers,
} from '../src/lib/currencyMath.ts';
import {
  computeSafeBackupSummary,
  stripSecretsDeep,
} from '../src/lib/safeBackupUtils.ts';
import {
  commitR32DocsWithAudit,
  extractFirebaseIdTokenFromRequest,
  extractR32ActorFromRequest,
} from './r32SettingsFirestore.ts';
import type {
  AccountCategory,
  CurrencyCode,
  EspacePost,
  EspacePostType,
  ExpertProfile,
  FounderDurationKey,
  InvoiceRecord,
  MachineryItem,
  MachineryRental,
  MaterialItem,
  MaterialOrderStatus,
  MaterialVisualKey,
  PaiementRecu,
  PaymentOperator,
  QuoteRequest,
  ReclamationRecord,
  ReclamationVerdict,
  SubscriptionCategoryCode,
  SubscriptionPayment,
  UserRole,
} from '../src/types.ts';
import {
  CODE_MAX_FAILURES,
  clearAuthFailures,
  clearCodeLoginFailuresForUser,
  createPlatformBackup,
  escapeHtmlSafe,
  getCodeLoginFailureStatsForUser,
  invalidateUserSessions,
  isSafeAttachmentDataUrl,
  isSafeMediaDataUrl,
  isSafeRemoteMediaUrl,
  lookupFirestoreUserForLogin,
  normalizeCodeLoginId,
  requireAuth,
  requireRole,
  sanitizeText,
  triggerAutomaticBackup,
  type AuthenticatedRequest,
} from './serverContext.ts';
import {
  ADMIN_SUPPORT_PHONE,
  DATA_DIR,
  addAdminLog,
  computePlatformStats,
  computeSecurityAlerts,
  decryptSecretCode,
  encryptSecretCode,
  generateNextMatricule,
  getDatabasePersistenceHealth,
  getDb,
  getEffectiveFounderEmail,
  getMachineryExpiryAlerts,
  hashPassword,
  recordAccountActivationLog,
  recordTraceability,
  repairMemberPhotos,
  resolveBillboardAds,
  restoreDatabaseFromBackup,
  runInactivityCleanup,
  safeMergeDatabaseFromBackup,
  sanitizeUser,
  sanitizeUserForAdmin,
  saveDatabase,
  syncLinkedClientExpertRecords,
  type DatabaseState,
  type StoredUser,
} from './store.ts';

export function registerAdminOpsRoutes(app: Express): void {
  app.patch('/api/admin/payment-numbers', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rawItems = req.body?.items;
    const items = sanitizePaymentNumbers(rawItems);
    db.paymentNumbers = items;
    db.subscriptionConfig.paymentNumbers = items;
    const activeMpesa = items.find((n) => n.operator === 'M-Pesa' && n.phone);
    if (activeMpesa) {
      db.subscriptionConfig.mpesaNumber = activeMpesa.phone;
      db.subscriptionConfig.mpesaName = activeMpesa.acceptedName;
    }
    addAdminLog('Mise à jour Numéros de Paiement', `${items.length} opérateurs officiels configurés`);
    saveDatabase();
    res.json({
      ok: true,
      paymentNumbers: items,
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/departments', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 80);
    const description = sanitizeText(req.body?.description, 240);
    const services = sanitizeText(req.body?.services, 240)
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const basePriceRaw = Number(req.body?.basePriceCdf);
    const basePriceCdf = Number.isFinite(basePriceRaw) && basePriceRaw > 0 ? Math.round(basePriceRaw) : undefined;
    const province = sanitizeText(req.body?.province, 60) || undefined;
    const commune = sanitizeText(req.body?.commune, 60) || undefined;
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    if (name.length < 3) {
      res.status(400).json({ error: 'Nom de service / département requis.' });
      return;
    }
    const dept = {
      id: `dept-${Date.now()}`,
      name,
      priority: Boolean(req.body?.priority),
      order: db.departments.length + 1,
      iconKey: sanitizeText(req.body?.iconKey, 30) || 'briefcase',
      description: description || 'Service officiel NAYOpro disponible en RDC.',
      services: services.length > 0 ? services : [name],
      active: true,
      basePriceCdf,
      province,
      commune,
      photoDataUrl,
    };
    db.departments.push(dept);
    addAdminLog('Ajout Service / Département', name);
    saveDatabase();
    res.status(201).json({ department: dept, departments: db.departments, logs: db.adminLogs });
  });

  app.patch('/api/admin/departments/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const dept = db.departments.find((d) => d.id === req.params.id);
    if (!dept) {
      res.status(404).json({ error: 'Département introuvable.' });
      return;
    }
    const hasEditFields =
      req.body &&
      (typeof req.body.name === 'string' ||
        typeof req.body.description === 'string' ||
        typeof req.body.services === 'string' ||
        req.body.basePriceCdf !== undefined ||
        typeof req.body.province === 'string' ||
        typeof req.body.commune === 'string' ||
        typeof req.body.photoDataUrl === 'string' ||
        typeof req.body.priority === 'boolean' ||
        typeof req.body.active === 'boolean');

    if (!hasEditFields) {
      dept.active = !dept.active;
      addAdminLog(dept.active ? 'Activation Service / Département' : 'Mise en pause Service / Département', dept.name);
    } else {
      if (typeof req.body.name === 'string' && sanitizeText(req.body.name, 80).length >= 3) {
        dept.name = sanitizeText(req.body.name, 80);
      }
      if (typeof req.body.description === 'string') {
        dept.description = sanitizeText(req.body.description, 240);
      }
      if (typeof req.body.services === 'string') {
        const list = sanitizeText(req.body.services, 240)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (list.length > 0) dept.services = list;
      }
      if (req.body.basePriceCdf !== undefined) {
        const p = Number(req.body.basePriceCdf);
        dept.basePriceCdf = Number.isFinite(p) && p > 0 ? Math.round(p) : undefined;
      }
      if (typeof req.body.province === 'string') dept.province = sanitizeText(req.body.province, 60) || undefined;
      if (typeof req.body.commune === 'string') dept.commune = sanitizeText(req.body.commune, 60) || undefined;
      if (typeof req.body.priority === 'boolean') dept.priority = req.body.priority;
      if (typeof req.body.active === 'boolean') dept.active = req.body.active;
      if (req.body.photoDataUrl) {
        const safe = isSafeAttachmentDataUrl(req.body.photoDataUrl);
        if (safe) dept.photoDataUrl = safe;
      }
      addAdminLog('Modification Service / Département', dept.name);
    }
    saveDatabase();
    res.json({ department: dept, departments: db.departments, logs: db.adminLogs });
  });

  app.delete('/api/admin/departments/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.departments.findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Service / Département introuvable.' });
      return;
    }
    const [removed] = db.departments.splice(idx, 1);
    addAdminLog('Suppression Service / Département', removed.name);
    saveDatabase();
    res.json({ ok: true, departments: db.departments, logs: db.adminLogs });
  });

  app.post('/api/admin/reports/:id/resolve', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const report = db.reports.find((r) => r.id === req.params.id);
    if (!report) {
      res.status(404).json({ error: 'Signalement introuvable.' });
      return;
    }
    report.status = 'Résolu';
    if (req.body?.hideReview && report.targetType === 'review') {
      const rev = db.reviews.find((r) => r.id === report.targetId);
      if (rev) rev.hidden = true;
    }
    addAdminLog('Traitement Signalement', `${report.providerName} (${report.reason.slice(0, 40)})`);
    saveDatabase();
    res.json({ report, reports: db.reports, reviews: db.reviews, logs: db.adminLogs });
  });

  app.patch('/api/admin/reviews/:id/toggle', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rev = db.reviews.find((r) => r.id === req.params.id);
    if (!rev) {
      res.status(404).json({ error: 'Avis introuvable.' });
      return;
    }
    rev.hidden = !rev.hidden;
    addAdminLog(rev.hidden ? 'Masquage Avis' : 'Restauration Avis', `${rev.providerName} — ${rev.clientName}`);
    saveDatabase();
    res.json({ review: rev, reviews: db.reviews, logs: db.adminLogs });
  });

  app.patch('/api/admin/users/:id/suspend', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    user.suspended = !user.suspended;
    invalidateUserSessions(user);
    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        if (user.suspended) {
          prov.subscriptionStatus = 'SUSPENDU';
        } else if (prov.subscriptionStatus === 'SUSPENDU') {
          const hasValidSub = prov.subscriptionEndAt && Date.parse(prov.subscriptionEndAt) > Date.now();
          prov.subscriptionStatus = hasValidSub ? 'ACTIF' : 'EN ATTENTE';
        }
      }
    }
    addAdminLog(user.suspended ? 'Blocage Compte Utilisateur' : 'Déblocage Compte Utilisateur', `${user.name} (${user.matricule || user.role})`);
    saveDatabase();
    res.json({
      user: sanitizeUser(user),
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/users/:id/block', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase() === 'UNBLOCK' ? 'UNBLOCK' : 'BLOCK';
    const reason = sanitizeText(req.body?.reason, 200);
    user.suspended = action === 'BLOCK';
    invalidateUserSessions(user);

    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        if (user.suspended) {
          prov.subscriptionStatus = 'SUSPENDU';
        } else if (prov.subscriptionStatus === 'SUSPENDU') {
          const hasValidSub = prov.subscriptionEndAt && Date.parse(prov.subscriptionEndAt) > Date.now();
          prov.subscriptionStatus = hasValidSub ? 'ACTIF' : 'EN ATTENTE';
        }
      }
      if (user.suspended) {
        for (const ad of db.billboardAds) {
          if (ad.providerId === user.providerId && ad.status === 'ACTIVE') {
            ad.status = 'SUSPENDUE';
          }
        }
      }
    }

    addAdminLog(
      user.suspended ? 'Blocage Sécurité Administrateur' : 'Déblocage Compte Administrateur',
      `${user.name} (${user.matricule || user.role})${reason ? ` — ${reason}` : ''}`
    );
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/users/:id/activate', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    const now = new Date();
    const days = db.subscriptionConfig.durationDays || 30;
    const nowIso = now.toISOString();
    user.suspended = false;
    user.subscriptionStatus = 'ACTIF';
    user.subscriptionStartAt = nowIso;
    user.subscriptionEndAt = new Date(now.getTime() + days * 86400000).toISOString();
    user.activationSource = 'MANUEL_BOSS';
    user.activatedAt = nowIso;
    user.activatedBy = 'Boss NAYOpro';
    let targetCategory: string = user.role;
    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        prov.subscriptionStatus = 'ACTIF';
        prov.subscriptionStartAt = nowIso;
        prov.subscriptionEndAt = new Date(now.getTime() + days * 86400000).toISOString();
        // Règle d'activation Boss #6 : activé gratuitement par le Boss != vérifié
        prov.verified = false;
        prov.idVerified = false;
        prov.verificationTier = 'NIVEAU_1';
        prov.activationSource = 'MANUEL_BOSS';
        prov.activatedAt = nowIso;
        prov.activatedBy = 'Boss NAYOpro';
        targetCategory = prov.accountCategory || user.role;
      }
    }
    if (user.jobMatricule) {
      user.jobStatus = 'ACTIF';
      for (const appItem of db.applications) {
        if (appItem.candidateUserId === user.id || appItem.matricule === user.jobMatricule) {
          appItem.paymentStatus = 'ACTIF';
        }
      }
    }
    recordAccountActivationLog({
      targetUserId: user.id,
      targetProviderId: user.providerId,
      targetName: user.name,
      targetCategory,
      source: 'MANUEL_BOSS',
      actorName: 'Boss NAYOpro',
      note: `Activation gratuite manuelle (${days}j) — sans badge vérifié ni panneau`,
    });
    addAdminLog('Activation gratuite par le Boss (sans badge vérifié)', `${user.name} (${user.matricule || user.jobMatricule || user.role})`);
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  function computeFounderEndDate(baseMs: number, durationKey: string, sign: 1 | -1 = 1): { endMs: number; label: string } {
    const key = durationKey.toUpperCase() as FounderDurationKey | '1_WEEK';
    const DAY = 86400000;
    let deltaMs = 30 * DAY;
    let label = '1 mois';
    if (key === '5_DAYS') { deltaMs = 5 * DAY; label = '5 jours'; }
    else if (key === '7_DAYS' || key === '1_WEEK') { deltaMs = 7 * DAY; label = '7 jours'; }
    else if (key === '2_WEEKS') { deltaMs = 14 * DAY; label = '2 semaines'; }
    else if (key === '3_WEEKS') { deltaMs = 21 * DAY; label = '3 semaines'; }
    else if (key === '4_WEEKS') { deltaMs = 28 * DAY; label = '4 semaines'; }
    else if (key === '1_MONTH') { deltaMs = 30 * DAY; label = '1 mois'; }
    else if (key === '2_MONTHS') { deltaMs = 60 * DAY; label = '2 mois'; }
    else if (key === '3_MONTHS') { deltaMs = 90 * DAY; label = '3 mois'; }
    else if (key === '4_MONTHS') { deltaMs = 120 * DAY; label = '4 mois'; }
    else if (key === '1_YEAR') { deltaMs = 365 * DAY; label = '1 an'; }
    return { endMs: baseMs + sign * deltaMs, label };
  }

  // Activation abonnement Fondateur (10 durées + PROLONGER / RACCOURCIR / DÉSACTIVER) + Blocage Définitif Téléphone
  app.post('/api/admin/members/:id/activate-plan', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const actionRaw = sanitizeText(req.body?.action, 20).toUpperCase() || 'ACTIVER';
    const durationRaw = sanitizeText(req.body?.duration, 20).toUpperCase() || '1_MONTH';
    const startDateInput = sanitizeText(req.body?.startDate, 30);
    const nowMs = Date.now();
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;

    if (actionRaw === 'DESACTIVER') {
      if (provider) {
        provider.subscriptionStatus = 'EN ATTENTE';
        provider.activationSource = 'EN_ATTENTE';
        provider.verified = false;
        provider.dispoNow = false;
      }
      user.subscriptionStatus = 'EN ATTENTE';
      user.activationSource = 'EN_ATTENTE';
      if (user.jobMatricule) {
        user.jobStatus = 'EN ATTENTE';
        for (const appItem of db.applications) {
          if (appItem.candidateUserId === user.id || appItem.matricule === user.jobMatricule) {
            appItem.paymentStatus = 'EN ATTENTE';
          }
        }
      }
      recordAccountActivationLog({
        targetUserId: user.id,
        targetProviderId: provider?.id,
        targetName: user.name,
        targetCategory: provider?.accountCategory || user.role,
        source: 'PASSAGE_EN_ATTENTE',
        actorName: 'Boss NAYOpro',
        note: 'Compte repassé EN ATTENTE par le Boss',
      });
      addAdminLog('Désactivation immédiate Membre', `${user.name} (${user.matricule || user.role})`);
      saveDatabase();
      res.json({ user: sanitizeUserForAdmin(user), provider, stats: computePlatformStats(), logs: db.adminLogs });
      return;
    }

    user.suspended = false;
    let startMs = startDateInput && Number.isFinite(Date.parse(startDateInput)) ? Date.parse(startDateInput) : nowMs;
    let endMs = nowMs + 30 * 86400000;
    let label = '1 mois';

    if (actionRaw === 'PROLONGER') {
      const currentEnd = provider?.subscriptionEndAt ? Date.parse(provider.subscriptionEndAt) : nowMs;
      const base = Number.isFinite(currentEnd) && currentEnd > nowMs ? currentEnd : nowMs;
      const calc = computeFounderEndDate(base, durationRaw, 1);
      endMs = calc.endMs;
      label = calc.label;
      if (provider?.subscriptionStartAt && Number.isFinite(Date.parse(provider.subscriptionStartAt))) {
        startMs = Date.parse(provider.subscriptionStartAt);
      }
    } else if (actionRaw === 'RACCOURCIR') {
      const currentEnd = provider?.subscriptionEndAt ? Date.parse(provider.subscriptionEndAt) : nowMs + 7 * 86400000;
      const calc = computeFounderEndDate(Number.isFinite(currentEnd) ? currentEnd : nowMs, durationRaw, -1);
      endMs = Math.max(nowMs + 3600000, calc.endMs);
      label = calc.label;
      if (provider?.subscriptionStartAt && Number.isFinite(Date.parse(provider.subscriptionStartAt))) {
        startMs = Date.parse(provider.subscriptionStartAt);
      }
    } else {
      const calc = computeFounderEndDate(startMs, durationRaw, 1);
      endMs = calc.endMs;
      label = calc.label;
    }

    const startIso = new Date(startMs).toISOString();
    const endIso = new Date(endMs).toISOString();

    const nowIsoAct = new Date(nowMs).toISOString();
    user.subscriptionStatus = 'ACTIF';
    user.subscriptionStartAt = startIso;
    user.subscriptionEndAt = endIso;
    user.activationSource = user.activationSource === 'AUTO_PAIEMENT' ? 'AUTO_PAIEMENT' : 'MANUEL_BOSS';
    user.activatedAt = nowIsoAct;
    user.activatedBy = 'Boss NAYOpro';
    if (provider) {
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionStartAt = startIso;
      provider.subscriptionEndAt = endIso;
      // Règle d'activation Boss #6 : activation manuelle Boss != badge vérifié
      if (provider.activationSource !== 'AUTO_PAIEMENT') {
        provider.verified = false;
        provider.idVerified = false;
        provider.verificationTier = 'NIVEAU_1';
        provider.activationSource = 'MANUEL_BOSS';
      }
      provider.activatedAt = nowIsoAct;
      provider.activatedBy = 'Boss NAYOpro';
    }
    if (user.jobMatricule) {
      user.jobStatus = 'ACTIF';
      for (const appItem of db.applications) {
        if (appItem.candidateUserId === user.id || appItem.matricule === user.jobMatricule) {
          appItem.paymentStatus = 'ACTIF';
        }
      }
    }

    const verb = actionRaw === 'PROLONGER' ? 'Prolongation' : actionRaw === 'RACCOURCIR' ? 'Raccourcissement' : 'Activation';
    recordAccountActivationLog({
      targetUserId: user.id,
      targetProviderId: provider?.id,
      targetName: user.name,
      targetCategory: provider?.accountCategory || user.role,
      source: 'MANUEL_BOSS',
      actorName: 'Boss NAYOpro',
      note: `${verb} manuelle (${label}, jusqu'au ${endIso.slice(0, 10)})`,
    });
    addAdminLog(`${verb} Abonnement (${label})`, `${user.name} (${user.matricule || user.role})`);
    recordTraceability({
      category: 'ABONNEMENT',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: user.name,
      targetMatricule: user.matricule || user.jobMatricule,
      summary: `${verb} compte ${user.matricule || user.name} — durée ${label} (jusqu'au ${endIso.slice(0, 10)}).`,
      refCode: user.matricule,
    });
    syncLinkedClientExpertRecords(db, {
      userId: user.id,
      providerId: provider?.id,
      forceSubscriptionFromProvider: true,
    });
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      provider,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/members/:id/validate-payment', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const operatorRaw = (sanitizeText(req.body?.operator, 40) || 'M-Pesa') as PaymentOperator;
    const amountCdf = Math.max(0, Math.round(Number(req.body?.amountCdf) || db.subscriptionConfig.monthlyPriceCdf || 25000));
    const currencyRaw = sanitizeText(req.body?.currency, 10).toUpperCase();
    const currency: CurrencyCode = currencyRaw === 'USD' ? 'USD' : currencyRaw === 'EUR' ? 'EUR' : 'CDF';
    const rawPayerPhone = sanitizeText(req.body?.telephonePaiement || req.body?.payerPhone, 40);
    const normPayer = normalizePhoneDigits(rawPayerPhone);
    const telephonePaiement = normPayer.length >= 9 ? `+${normPayer}` : rawPayerPhone || undefined;
    const telephoneInscription = sanitizeText(user.phone || provider?.phone, 40) || undefined;
    const transactionRef = sanitizeText(req.body?.referenceTransaction || req.body?.transactionRef, 80) || `ADMIN-VAL-${Date.now().toString().slice(-6)}`;
    const normTxRef = normalizeRefKey(transactionRef);
    const hasExplicitExternalRef = Boolean(req.body?.referenceTransaction || req.body?.transactionRef);
    let adminPayLock: string | null = null;
    try {
      if (hasExplicitExternalRef && normTxRef) {
        adminPayLock = acquirePaymentRefLock(normTxRef);
        if (!adminPayLock) {
          res.status(409).json({ error: 'Cette référence est déjà en cours de validation.' });
          return;
        }
        const conflict = findPaymentRefAcrossCollections(db, normTxRef);
        if (conflict && conflict.collection !== 'payments') {
          res.status(409).json({
            error: `Référence déjà utilisée dans ${conflict.collection} (${conflict.recordId}). Validation refusée.`,
            code: 'DUPLICATE_REF',
          });
          return;
        }
        if (conflict && conflict.collection === 'payments') {
          const matchedPay = db.payments.find((p) => p.id === conflict.recordId);
          const isSameMemberPending =
            matchedPay &&
            (matchedPay.status === 'En attente' || matchedPay.statut === 'en_attente') &&
            (matchedPay.userId === user.id || matchedPay.accountUserId === user.id || (provider && matchedPay.providerId === provider.id));
          if (!isSameMemberPending) {
            res.status(409).json({
              error: `Référence déjà utilisée par un autre paiement (${conflict.recordId}). Validation refusée.`,
              code: 'DUPLICATE_REF',
            });
            return;
          }
        }
      }
    const proofImageName = sanitizeText(req.body?.proofImageName, 120) || undefined;
    const proofDataUrl = isSafeAttachmentDataUrl(req.body?.proofDataUrl);
    const nowIso = new Date().toISOString();

    const updatedAbonnementIds: string[] = [];
    for (const p of db.payments) {
      const matchesMember =
        (provider && (p.providerId === provider.id || p.expertId === provider.id)) ||
        p.userId === user.id ||
        p.accountUserId === user.id ||
        (telephoneInscription &&
          (isSameNormalizedPhone(p.telephoneInscription, telephoneInscription) ||
            isSameNormalizedPhone(p.payerPhone, telephoneInscription) ||
            isSameNormalizedPhone(p.telephonePaiement, telephoneInscription)));
      if (matchesMember && (p.status === 'En attente' || p.statut === 'en_attente')) {
        p.status = 'Validé';
        p.statut = 'valide';
        p.validatedAt = nowIso;
        if (telephonePaiement && !p.telephonePaiement) {
          p.telephonePaiement = telephonePaiement;
          p.payerPhone = telephonePaiement;
        }
        updatedAbonnementIds.push(p.id);
      }
    }

    const paymentId = `pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const payment: SubscriptionPayment = {
      id: paymentId,
      providerId: provider?.id || user.id,
      expertId: provider?.id || user.id,
      userId: user.id,
      accountUserId: user.id,
      matricule: provider?.matricule || user.matricule,
      providerName: provider?.name || user.name,
      nomExpert: provider?.name || user.name,
      accountType: user.role === 'ENTREPRISE' ? 'ENTREPRISE' : user.role === 'PRESTATAIRE' ? 'PRESTATAIRE' : 'CLIENT',
      accountCategory: (provider?.accountCategory || 'EXPERT') as AccountCategory,
      operator: operatorRaw,
      operateur: operatorRaw,
      amountCdf,
      montant: amountCdf,
      currency,
      paidAmount: convertFromCdf(amountCdf, currency, db.exchangeRates),
      payerPhone: telephonePaiement,
      telephonePaiement,
      telephoneInscription,
      transactionRef: normTxRef || transactionRef,
      referenceTransaction: normTxRef || transactionRef,
      proofImageName,
      proofDataUrl,
      captureUrl: proofDataUrl,
      status: 'Validé' as const,
      statut: 'valide',
      receiptCode: `NAYO-REC-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: sanitizeText(req.body?.paidAt, 40) || nowIso,
      dateSoumission: sanitizeText(req.body?.paidAt, 40) || nowIso,
      validatedAt: nowIso,
    };

    if (!Array.isArray(db.paiementsRecus)) db.paiementsRecus = [];
    const effectiveRef = normTxRef || transactionRef;
    const paiementRecu: PaiementRecu = {
      id: `pr-admin-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      operator: operatorRaw,
      operateur: operatorRaw,
      transactionRef: effectiveRef,
      referenceTransaction: effectiveRef,
      reference: effectiveRef,
      amountCdf,
      montant: amountCdf,
      senderPhone: telephonePaiement,
      numeroPayeur: telephonePaiement,
      telephonePaiement,
      telephoneInscription,
      senderName: provider?.name || user.name,
      nomExpert: provider?.name || user.name,
      expertId: provider?.id || user.id,
      abonnementId: updatedAbonnementIds[0] || payment.id,
      matchedAbonnementId: updatedAbonnementIds[0] || payment.id,
      receivedAtIso: nowIso,
      dateValidation: nowIso,
      source: 'validation_manuelle_admin',
      createdAt: nowIso,
      rawSmsText: `Validation manuelle admin pour ${provider?.name || user.name} — Réf: ${effectiveRef} — Tél payeur: ${telephonePaiement || 'non précisé'}`,
    };
    payment.matchedPaiementRecuId = paiementRecu.id;
    db.payments.unshift(payment);
    db.paiementsRecus.unshift(paiementRecu);

    const paidEndIso = new Date(Date.now() + (db.subscriptionConfig.durationDays || 30) * 86400000).toISOString();
    user.subscriptionStatus = 'ACTIF';
    user.subscriptionStartAt = nowIso;
    user.subscriptionEndAt = paidEndIso;
    user.activationSource = 'ADMIN_MANUAL';
    user.activatedAt = nowIso;
    user.activatedBy = 'Admin NAYOpro (validation manuelle)';
    if (provider) {
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionStartAt = nowIso;
      provider.subscriptionEndAt = paidEndIso;
      provider.activationSource = 'ADMIN_MANUAL';
      provider.activatedAt = nowIso;
      provider.activatedBy = 'Admin NAYOpro (validation manuelle)';
    }

    syncLinkedClientExpertRecords(db, {
      userId: user.id,
      providerId: provider?.id,
      forceSubscriptionFromProvider: true,
    });
    recordAccountActivationLog({
      targetUserId: user.id,
      targetProviderId: provider?.id,
      targetName: user.name,
      targetCategory: provider?.accountCategory || user.role,
      source: 'ADMIN_MANUAL',
      actorName: 'Admin NAYOpro (validation manuelle)',
      reference: effectiveRef,
      note: `${operatorRaw} — ${amountCdf.toLocaleString('fr-FR')} CDF`,
    });
      addAdminLog('Validation Paiement Administrateur', `${user.name} — ${operatorRaw} (${amountCdf.toLocaleString('fr-FR')} CDF) [Réf: ${effectiveRef}] [ADMIN_MANUAL]`);
      if (!saveDatabase()) {
        res.status(503).json({ error: 'Sauvegarde serveur impossible : validation non confirmée.' });
        return;
      }
      triggerAutomaticBackup('AUTO_PAIEMENT');
      res.status(201).json({
        payment,
        paiementRecu,
        updatedAbonnementIds,
        payments: db.payments,
        paiementsRecus: db.paiementsRecus,
        stats: computePlatformStats(),
        logs: db.adminLogs,
      });
    } finally {
      if (adminPayLock) releasePaymentRefLock(adminPayLock);
    }
  });

  app.post('/api/admin/payments/:id/decision', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.paiementsRecus)) db.paiementsRecus = [];
    const payment = db.payments.find((p) => p.id === req.params.id);
    if (!payment) {
      res.status(404).json({ error: 'Paiement / capture introuvable.' });
      return;
    }
    const decision = sanitizeText(req.body?.decision, 20).toUpperCase() === 'REFUSER' ? 'REFUSER' : 'VALIDER';
    if (payment.status === 'Validé' || payment.statut === 'valide') {
      res.status(409).json({
        error: decision === 'VALIDER'
          ? 'Ce paiement a déjà été validé. Double validation bloquée.'
          : 'Impossible de refuser un paiement déjà validé.',
        code: 'PAYMENT_ALREADY_VALIDATED',
      });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 220) || 'Capture non conforme ou illisible.';
    const provider = db.providers.find((p) => p.id === payment.providerId || p.id === payment.expertId) || null;
    const nowIso = new Date().toISOString();
    let paiementRecu: PaiementRecu | null = null;
    const decisionRef = normalizeRefKey(payment.referenceTransaction || payment.transactionRef);
    let decisionLock: string | null = null;
    if (decision === 'VALIDER' && decisionRef && decisionRef.length >= 4) {
      decisionLock = acquirePaymentRefLock(decisionRef);
      if (!decisionLock) {
        res.status(409).json({ error: 'Cette référence est déjà en cours de validation.' });
        return;
      }
      const conflict = findPaymentRefAcrossCollections(db, decisionRef, {
        excludeCollection: 'payments',
        excludeId: payment.id,
      });
      if (conflict && conflict.collection !== 'paiementsRecus') {
        releasePaymentRefLock(decisionLock);
        res.status(409).json({
          error: `Référence déjà utilisée dans ${conflict.collection} (${conflict.recordId}). Validation refusée.`,
          code: 'DUPLICATE_REF',
        });
        return;
      }
    }

    try {
      if (decision === 'VALIDER') {
        payment.status = 'Validé';
        payment.statut = 'valide';
        payment.validatedAt = nowIso;
        payment.rejectionReason = undefined;
      payment.verificationStatus = 'CORRECT';
      const catCode: SubscriptionCategoryCode = (payment.categoryCode as SubscriptionCategoryCode) || 'C';
      const catMeta = SUBSCRIPTION_CATEGORIES[catCode] || SUBSCRIPTION_CATEGORIES.C;
      const days = payment.durationDays || catMeta.durationDays || 30;
      const endIso = new Date(Date.now() + days * 86400000).toISOString();
      payment.expiresAt = endIso;
      payment.durationDays = days;
      payment.categoryCode = catCode;
      payment.categoryLabel = payment.categoryLabel || catMeta.shortLabel;

      const linkedUserForPay = db.users.find(
        (u) => u.id === payment.accountUserId || u.id === payment.userId || (provider && u.id === provider.userId)
      );
      if (linkedUserForPay) {
        linkedUserForPay.subscriptionStatus = 'ACTIF';
        linkedUserForPay.subscriptionCategory = catCode;
        linkedUserForPay.subscriptionStartAt = nowIso;
        linkedUserForPay.subscriptionEndAt = endIso;
        linkedUserForPay.activationSource = 'ADMIN_MANUAL';
        linkedUserForPay.activatedAt = nowIso;
        linkedUserForPay.activatedBy = 'Admin NAYOpro (validation manuelle)';
      }
      if (provider) {
        provider.subscriptionStatus = 'ACTIF';
        provider.subscriptionCategory = catCode;
        provider.subscriptionStartAt = nowIso;
        provider.subscriptionEndAt = endIso;
        provider.subscriptionRejectionReason = undefined;
        // Règle 33 : le paiement active le compte, le badge vérifié vient uniquement du mérite (avis réels)
        provider.activationSource = 'ADMIN_MANUAL';
        provider.activatedAt = nowIso;
        provider.activatedBy = 'Admin NAYOpro (validation manuelle)';
        provider.dispoNow = true;
      }
      recordAccountActivationLog({
        targetUserId: linkedUserForPay?.id || payment.userId,
        targetProviderId: provider?.id,
        targetName: payment.providerName || linkedUserForPay?.name || 'Membre',
        targetCategory: provider?.accountCategory || payment.accountCategory || 'EXPERT',
        source: 'ADMIN_MANUAL',
        actorName: 'Admin NAYOpro (validation manuelle)',
        reference: payment.transactionRef,
        note: `${payment.amountCdf.toLocaleString('fr-FR')} CDF [${catMeta.shortLabel}]`,
      });

      const effectiveRef = normalizeRefKey(payment.referenceTransaction || payment.transactionRef) || payment.transactionRef;
      const existingTrace = db.paiementsRecus.find(
        (pr) =>
          pr.abonnementId === payment.id ||
          pr.matchedAbonnementId === payment.id ||
          (effectiveRef && normalizeRefKey(pr.referenceTransaction || pr.transactionRef) === effectiveRef)
      );
      if (!existingTrace) {
        paiementRecu = {
          id: `pr-val-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          operator: payment.operateur || payment.operator || 'M-Pesa',
          operateur: payment.operateur || payment.operator || 'M-Pesa',
          transactionRef: effectiveRef,
          referenceTransaction: effectiveRef,
          reference: effectiveRef,
          amountCdf: Number(payment.montant ?? payment.amountCdf) || 0,
          montant: Number(payment.montant ?? payment.amountCdf) || 0,
          senderPhone: payment.telephonePaiement || payment.payerPhone,
          numeroPayeur: payment.telephonePaiement || payment.payerPhone,
          telephonePaiement: payment.telephonePaiement || payment.payerPhone,
          telephoneInscription: payment.telephoneInscription || provider?.phone,
          senderName: payment.nomExpert || payment.providerName,
          nomExpert: payment.nomExpert || payment.providerName,
          expertId: payment.expertId || payment.providerId,
          abonnementId: payment.id,
          matchedAbonnementId: payment.id,
          receivedAtIso: nowIso,
          dateValidation: nowIso,
          source: 'validation_manuelle_admin',
          createdAt: nowIso,
          rawSmsText: `Validation manuelle admin (capture ${payment.id}) — Réf: ${effectiveRef} — Tél payeur: ${payment.telephonePaiement || payment.payerPhone || 'non précisé'}`,
        };
        db.paiementsRecus.unshift(paiementRecu);
        payment.matchedPaiementRecuId = paiementRecu.id;
      } else {
        paiementRecu = existingTrace;
        payment.matchedPaiementRecuId = existingTrace.id;
      }

      syncLinkedClientExpertRecords(db, {
        userId: payment.accountUserId || payment.userId || provider?.userId,
        providerId: provider?.id,
        forceSubscriptionFromProvider: true,
      });
      addAdminLog(
        'Validation Capture Abonnement (1 clic)',
        `${payment.providerName} — ${payment.amountCdf.toLocaleString('fr-FR')} CDF [${catMeta.shortLabel}] (Réf: ${payment.transactionRef})`
      );
      recordTraceability({
        category: 'ABONNEMENT',
        actorName: 'Administrateur NAYOpro',
        actorMatricule: 'ADMIN-NAYO',
        targetName: payment.providerName,
        targetMatricule: provider?.matricule,
        summary: `Capture validée en 1 clic (${payment.amountCdf} CDF, ${catMeta.shortLabel}, Réf ${payment.transactionRef}) — profil ACTIF jusqu'au ${formatDateTimeExactCongo(endIso)}.`,
        refCode: payment.receiptCode,
      });
    } else {
      payment.status = 'Rejeté';
      payment.statut = 'refuse';
      payment.rejectionReason = reason;
      payment.verificationStatus = 'REJETÉE';
      if (provider && provider.subscriptionStatus !== 'ACTIF') {
        provider.subscriptionStatus = 'INACTIF';
        provider.subscriptionRejectionReason = reason;
      }
      addAdminLog('Refus Capture Abonnement', `${payment.providerName} (${payment.transactionRef}) — ${reason}`);
      recordTraceability({
        category: 'ABONNEMENT',
        actorName: 'Administrateur NAYOpro',
        actorMatricule: 'ADMIN-NAYO',
        targetName: payment.providerName,
        targetMatricule: provider?.matricule,
        summary: `Capture refusée (${payment.transactionRef}) : ${reason}`,
        refCode: payment.receiptCode,
      });
    }

      if (!saveDatabase()) {
        res.status(503).json({ error: 'Sauvegarde serveur impossible : décision non confirmée.' });
        return;
      }
      triggerAutomaticBackup('AUTO_PAIEMENT');
      res.json({
        payment,
        paiementRecu,
        payments: db.payments,
        paiementsRecus: db.paiementsRecus,
        provider,
        stats: computePlatformStats(),
        logs: db.adminLogs,
      });
    } finally {
      if (decisionLock) releasePaymentRefLock(decisionLock);
    }
  });

  // DÉFAUT 3 — [VÉRIFIER UNE RÉCLAMATION] Recherche unifiée par référence, téléphone payeur ou téléphone inscription
  app.get('/api/admin/reclamations/search', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rawQ = sanitizeText(typeof req.query?.q === 'string' ? req.query.q : '', 120);
    if (!rawQ) {
      res.status(400).json({ error: 'Saisissez une référence, un numéro payeur ou un numéro d’inscription.' });
      return;
    }
    const qLower = rawQ.toLowerCase();
    const qRef = normalizeRefKey(rawQ);
    const qPhone = normalizePhoneDigits(rawQ);
    const hasPhoneQuery = qPhone.length >= 8;

    const matchedUser =
      db.users.find(
        (u) =>
          (hasPhoneQuery && isSameNormalizedPhone(u.phone, rawQ)) ||
          (u.matricule && normalizeRefKey(u.matricule) === qRef) ||
          u.id === rawQ ||
          (qLower.length >= 3 && u.name.toLowerCase().includes(qLower))
      ) || null;

    const matchedProvider =
      db.providers.find(
        (p) =>
          (matchedUser?.providerId && p.id === matchedUser.providerId) ||
          (matchedUser && p.userId === matchedUser.id) ||
          (matchedUser?.linkedPersonId && p.linkedPersonId === matchedUser.linkedPersonId) ||
          (hasPhoneQuery && isSameNormalizedPhone(p.phone, rawQ)) ||
          (p.matricule && normalizeRefKey(p.matricule) === qRef) ||
          p.id === rawQ ||
          (qLower.length >= 3 && p.name.toLowerCase().includes(qLower))
      ) || null;

    const knownPhones = [
      matchedUser?.phone,
      matchedProvider?.phone,
      hasPhoneQuery ? rawQ : '',
    ].filter((ph): ph is string => Boolean(ph && normalizePhoneDigits(ph).length >= 8));

    const matchReasonsById: Record<string, string[]> = {};
    const addReason = (id: string, reason: string) => {
      if (!matchReasonsById[id]) matchReasonsById[id] = [];
      if (!matchReasonsById[id].includes(reason)) matchReasonsById[id].push(reason);
    };

    const leftAbonnements = (db.payments || []).filter((a) => {
      const aRef = normalizeRefKey(a.referenceTransaction || a.transactionRef);
      let matched = false;
      if (qRef.length >= 4 && aRef && (aRef === qRef || aRef.includes(qRef))) {
        addReason(a.id, `Référence : ${a.referenceTransaction || a.transactionRef}`);
        matched = true;
      }
      if (hasPhoneQuery && (isSameNormalizedPhone(a.telephonePaiement, rawQ) || isSameNormalizedPhone(a.payerPhone, rawQ))) {
        addReason(a.id, `Tél. paiement : ${a.telephonePaiement || a.payerPhone}`);
        matched = true;
      }
      if (hasPhoneQuery && isSameNormalizedPhone(a.telephoneInscription, rawQ)) {
        addReason(a.id, `Tél. inscription : ${a.telephoneInscription}`);
        matched = true;
      }
      if (matchedProvider && (a.providerId === matchedProvider.id || a.expertId === matchedProvider.id)) {
        addReason(a.id, `Expert : ${matchedProvider.matricule || matchedProvider.name}`);
        matched = true;
      }
      if (matchedUser && (a.userId === matchedUser.id || a.accountUserId === matchedUser.id)) {
        addReason(a.id, `Compte : ${matchedUser.matricule || matchedUser.name}`);
        matched = true;
      }
      if (!matched && knownPhones.some((kp) => isSameNormalizedPhone(a.telephoneInscription, kp) || isSameNormalizedPhone(a.telephonePaiement, kp) || isSameNormalizedPhone(a.payerPhone, kp))) {
        addReason(a.id, 'Téléphone associé au profil');
        matched = true;
      }
      if (!matched && qLower.length >= 3 && (a.nomExpert || a.providerName || '').toLowerCase().includes(qLower)) {
        addReason(a.id, `Nom : ${a.nomExpert || a.providerName}`);
        matched = true;
      }
      return matched;
    });

    const aboRefs = leftAbonnements
      .map((a) => normalizeRefKey(a.referenceTransaction || a.transactionRef))
      .filter((r) => r.length >= 4);
    const aboIds = new Set(leftAbonnements.map((a) => a.id));

    const rightPaiementsRecus = (db.paiementsRecus || []).filter((s) => {
      const sRef = normalizeRefKey(s.referenceTransaction || s.transactionRef || s.reference || '');
      let matched = false;
      if (qRef.length >= 4 && sRef && (sRef === qRef || sRef.includes(qRef))) {
        addReason(s.id, `Référence : ${s.referenceTransaction || s.transactionRef || s.reference}`);
        matched = true;
      }
      if (hasPhoneQuery && (isSameNormalizedPhone(s.telephonePaiement, rawQ) || isSameNormalizedPhone(s.numeroPayeur, rawQ) || isSameNormalizedPhone(s.senderPhone, rawQ))) {
        addReason(s.id, `Tél. paiement : ${s.telephonePaiement || s.numeroPayeur || s.senderPhone}`);
        matched = true;
      }
      if (hasPhoneQuery && isSameNormalizedPhone(s.telephoneInscription, rawQ)) {
        addReason(s.id, `Tél. inscription : ${s.telephoneInscription}`);
        matched = true;
      }
      if (sRef && aboRefs.includes(sRef)) {
        addReason(s.id, `Correspond à la référence soumise (${sRef})`);
        matched = true;
      }
      if ((s.abonnementId && aboIds.has(s.abonnementId)) || (s.matchedAbonnementId && aboIds.has(s.matchedAbonnementId))) {
        addReason(s.id, 'Lié à l’abonnement soumis');
        matched = true;
      }
      if (matchedProvider && s.expertId === matchedProvider.id) {
        addReason(s.id, `Expert : ${matchedProvider.matricule || matchedProvider.name}`);
        matched = true;
      }
      if (!matched && knownPhones.some((kp) => isSameNormalizedPhone(s.telephonePaiement, kp) || isSameNormalizedPhone(s.numeroPayeur, kp) || isSameNormalizedPhone(s.senderPhone, kp) || isSameNormalizedPhone(s.telephoneInscription, kp))) {
        addReason(s.id, 'Téléphone associé au profil');
        matched = true;
      }
      return matched;
    });

    const blockedAttempts = (db.blockedAttempts || []).filter((b) => {
      const bRef = normalizeRefKey(b.transactionRef);
      return (
        (qRef.length >= 4 && bRef && (bRef === qRef || bRef.includes(qRef))) ||
        (hasPhoneQuery && isSameNormalizedPhone(b.userPhone, rawQ)) ||
        (matchedUser && b.userId === matchedUser.id)
      );
    });

    const exactSmsMatch =
      rightPaiementsRecus.find((s) => {
        const sRef = normalizeRefKey(s.referenceTransaction || s.transactionRef || s.reference || '');
        return (qRef.length >= 4 && sRef === qRef) || (sRef && aboRefs.includes(sRef));
      }) ||
      rightPaiementsRecus[0] ||
      null;

    const hasValidatedAbo = leftAbonnements.some((a) => a.status === 'Validé' || a.statut === 'valide');
    const suggestedVerdict: ReclamationVerdict =
      rightPaiementsRecus.length > 0 || hasValidatedAbo
        ? 'VRAI'
        : leftAbonnements.length > 0
          ? 'ORANGE'
          : 'FAUX';

    res.json({
      query: rawQ,
      leftAbonnements,
      rightPaiementsRecus,
      blockedAttempts,
      matchedUser: matchedUser ? sanitizeUserForAdmin(matchedUser) : null,
      matchedProvider,
      matchReasonsById,
      suggestedVerdict,
      exactSmsMatch,
    });
  });

  app.post('/api/admin/reclamations', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.reclamations)) db.reclamations = [];
    if (!Array.isArray(db.paiementsRecus)) db.paiementsRecus = [];
    const nowIso = new Date().toISOString();
    const verdictRaw = sanitizeText(req.body?.verdict, 20).toUpperCase();
    const verdict: ReclamationVerdict =
      verdictRaw === 'VRAI' || verdictRaw === 'VERTE'
        ? 'VRAI'
        : verdictRaw === 'ORANGE'
          ? 'ORANGE'
          : 'FAUX';
    const providerId = sanitizeText(req.body?.providerId, 128);
    const providerName = sanitizeText(req.body?.providerName, 160) || 'Membre';
    const providerPhone = sanitizeText(req.body?.providerPhone, 40) || undefined;
    const transactionRef = normalizeRefKey(sanitizeText(req.body?.transactionRef, 80)) || sanitizeText(req.body?.transactionRef, 80);
    const operator = sanitizeText(req.body?.operator, 40) || 'M-Pesa';
    const amountCdf = Math.max(0, Math.round(Number(req.body?.amountCdf) || 0));
    const approveAccount = Boolean(req.body?.approveAccount);

    const reclamation: ReclamationRecord = {
      id: `rec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      providerId,
      providerName,
      providerPhone,
      transactionRef,
      operator,
      amountCdf,
      submissionDate: nowIso,
      verdict,
      adminVerdictNote: sanitizeText(req.body?.adminVerdictNote, 400) || undefined,
      reviewed: true,
      approved: approveAccount && verdict === 'VRAI',
      searchQuery: sanitizeText(req.body?.searchQuery, 120) || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    db.reclamations.unshift(reclamation);

    let provider = db.providers.find((p) => p.id === providerId) || null;
    if (approveAccount && verdict === 'VRAI' && provider) {
      const endIso = new Date(Date.now() + 30 * 86400000).toISOString();
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionStartAt = nowIso;
      provider.subscriptionEndAt = endIso;
      provider.activationSource = 'ADMIN_MANUAL';
      provider.activatedAt = nowIso;
      provider.activatedBy = 'Admin NAYOpro (réclamation vérifiée)';
      syncLinkedClientExpertRecords(db, {
        userId: provider.userId,
        providerId: provider.id,
        forceSubscriptionFromProvider: true,
      });
    }

    addAdminLog('Verdict Réclamation', `${providerName} — ${verdict} (${transactionRef || 'sans réf'})`);
    saveDatabase();
    res.status(201).json({ reclamation, provider, reclamations: db.reclamations });
  });

  app.post('/api/admin/paiements-recus', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.paiementsRecus)) db.paiementsRecus = [];
    const nowIso = new Date().toISOString();
    const rawMessage = sanitizeText(req.body?.rawMessage || req.body?.rawSmsText, 1000);
    const operator = sanitizeText(req.body?.operator || req.body?.operateur, 40) || 'M-Pesa';
    const rawRef = sanitizeText(req.body?.referenceTransaction || req.body?.transactionRef || req.body?.reference, 80);
    const extractedRef =
      rawRef ||
      (rawMessage.match(/\b([A-Z]{2}\d{6}\.\d{4}\.[A-Z]\d{4,6}|[A-Z0-9]{9,14})\b/i)?.[1] || '');
    const normRef = normalizeRefKey(extractedRef);
    const rawAmount = Number(req.body?.amountCdf ?? req.body?.montant);
    const extractedAmount =
      Number.isFinite(rawAmount) && rawAmount > 0
        ? Math.round(rawAmount)
        : Number((rawMessage.match(/(\d[\d\s.,]{2,10})\s*(?:CDF|FC)/i)?.[1] || '0').replace(/[^\d]/g, '')) || 0;
    const rawPhone = sanitizeText(
      req.body?.telephonePaiement || req.body?.senderPhone || req.body?.numeroPayeur,
      40
    );
    const normPhone = normalizePhoneDigits(rawPhone);
    const telephonePaiement = normPhone.length >= 9 ? `+${normPhone}` : rawPhone || undefined;

    const matchedAbo = db.payments.find(
      (a) =>
        (normRef && normalizeRefKey(a.referenceTransaction || a.transactionRef) === normRef) ||
        (normPhone.length >= 9 &&
          (isSameNormalizedPhone(a.telephonePaiement, telephonePaiement) ||
            isSameNormalizedPhone(a.payerPhone, telephonePaiement)))
    );

    const paiementRecu: PaiementRecu = {
      id: `pr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      operator,
      operateur: operator,
      transactionRef: normRef || extractedRef,
      referenceTransaction: normRef || extractedRef,
      reference: normRef || extractedRef,
      amountCdf: extractedAmount,
      montant: extractedAmount,
      senderPhone: telephonePaiement,
      numeroPayeur: telephonePaiement,
      telephonePaiement,
      telephoneInscription: matchedAbo?.telephoneInscription,
      senderName: sanitizeText(req.body?.senderName, 120) || matchedAbo?.nomExpert || matchedAbo?.providerName,
      nomExpert: matchedAbo?.nomExpert || matchedAbo?.providerName,
      expertId: matchedAbo?.expertId || matchedAbo?.providerId,
      abonnementId: matchedAbo?.id,
      matchedAbonnementId: matchedAbo?.id,
      receivedAtIso: nowIso,
      dateValidation: nowIso,
      rawSmsText: rawMessage || undefined,
      rawMessage: rawMessage || undefined,
      source: 'ADMIN_MANUAL',
      createdAt: nowIso,
    };
    db.paiementsRecus.unshift(paiementRecu);
    addAdminLog('Ajout SMS / Paiement Reçu', `${operator} — ${extractedAmount} CDF (Réf: ${normRef || 'N/A'})`);
    saveDatabase();
    res.status(201).json({ paiementRecu, paiementsRecus: db.paiementsRecus });
  });

  // OUTIL ADMIN : VÉRIFIER UNE RÉFÉRENCE (Point 10)
  app.post('/api/admin/verify-reference', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const queryRef = sanitizeText(req.body?.reference, 100);
    const normKey = normalizeRefKey(queryRef);

    if (!normKey || normKey.length < 4) {
      res.status(400).json({ error: 'Référence trop courte pour être vérifiée.' });
      return;
    }

    const existingPayment = db.payments.find((p) => normalizeRefKey(p.transactionRef) === normKey);
    const blocked = (db.blockedAttempts || []).find((b) => normalizeRefKey(b.transactionRef) === normKey);
    const globalMatch = findPaymentRefAcrossCollections(db, normKey);

    if (existingPayment) {
      res.json({
        exists: true,
        collection: 'payments',
        status: existingPayment.status,
        payment: existingPayment,
        providerName: existingPayment.providerName,
        validatedAt: existingPayment.validatedAt || existingPayment.createdAt,
        amountCdf: existingPayment.amountCdf,
        operator: existingPayment.operator,
        categoryLabel: existingPayment.categoryLabel || `Catégorie ${existingPayment.categoryCode || 'C'}`,
        blocked: false,
        message: `RÉFÉRENCE UTILISÉE par ${existingPayment.providerName} (${existingPayment.operator}) pour ${existingPayment.amountCdf.toLocaleString('fr-FR')} CDF le ${formatDateTimeExactCongo(existingPayment.validatedAt || existingPayment.createdAt)}. Statut: ${existingPayment.status}.`,
      });
      return;
    }

    if (blocked) {
      res.json({
        exists: true,
        collection: 'blockedAttempts',
        status: 'BLOQUÉE',
        attempt: blocked,
        providerName: blocked.userName,
        validatedAt: blocked.createdAt,
        amountCdf: blocked.paidAmountCdf || 0,
        operator: blocked.operator,
        blocked: true,
        message: `RÉFÉRENCE DÉJÀ ASSOCIÉE À UNE TENTATIVE BLOQUÉE par ${blocked.userName} (${blocked.userPhone}) : ${blocked.detail}.`,
      });
      return;
    }

    if (globalMatch) {
      res.json({
        exists: true,
        collection: globalMatch.collection,
        status: globalMatch.status || 'UTILISÉE',
        providerName: globalMatch.ownerName || 'Inconnu',
        validatedAt: globalMatch.createdAt || '',
        amountCdf: globalMatch.amountCdf || 0,
        operator: globalMatch.operator || '',
        blocked: false,
        message: `RÉFÉRENCE DÉJÀ PRÉSENTE dans ${globalMatch.collection} (${globalMatch.ownerName || globalMatch.recordId})${globalMatch.amountCdf ? ` pour ${globalMatch.amountCdf.toLocaleString('fr-FR')} CDF` : ''}. Statut: ${globalMatch.status || 'UTILISÉE'}.`,
      });
      return;
    }

    res.json({
      exists: false,
      blocked: false,
      reference: queryRef,
      message: 'RÉFÉRENCE JAMAIS UTILISÉE (vérifiée sur toutes les collections locales). Vous pouvez valider cette transaction en toute sécurité.',
    });
  });

  app.get('/api/admin/pending-phone-fixes', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const items = (db.pendingPhoneFixes || []).filter((item) => !item.resolvedAt);
    res.json({ ok: true, items });
  });

  app.post('/api/admin/pending-phone-fixes/:id/mark-resolved', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const targetId = sanitizeText(req.params.id, 120);
    const list = db.pendingPhoneFixes || [];
    const found = list.find((item) => item.id === targetId);
    if (!found) {
      res.status(404).json({ error: 'Correction téléphone introuvable.' });
      return;
    }
    found.firestoreSynced = true;
    found.firestoreStatus = 'ADMIN_SYNCED';
    found.resolvedAt = new Date().toISOString();

    const targetUser = db.users.find((u) => u.id === found.userId);
    if (targetUser && found.newPhoneCanonical) {
      targetUser.phone = found.newPhoneCanonical;
      targetUser.phoneStatus = 'OK';
      targetUser.phoneDigitsLength = found.newDigitsLength;
      targetUser.pendingPhoneFix = false;
      if (targetUser.providerId) {
        const prov = db.providers.find((p) => p.id === targetUser.providerId);
        if (prov) {
          prov.phone = found.newPhoneCanonical;
          prov.whatsapp = found.newPhoneCanonical;
        }
      }
      syncLinkedClientExpertRecords(db, {
        userId: targetUser.id,
        providerId: targetUser.providerId,
        forcePhone: found.newPhoneCanonical,
      });
    }

    addAdminLog('Sync Firestore ph_ Résolue', `${found.matricule} (${found.oldDigitsLength} → ${found.newDigitsLength} chiffres)`);
    saveDatabase();
    res.json({ ok: true });
  });

  // OUTIL ADMIN : CRÉER UN COMPTE POUR LUI & ACTIVER SON COMPTE (Point 14)
  app.post('/api/admin/members/create-and-activate', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 100);
    const phone = sanitizeText(req.body?.phone, 40);
    const phoneCheck = validateStrictPhone(phone, {
      required: true,
      countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
      dialCode: typeof req.body?.dialCode === 'string' ? req.body.dialCode : undefined,
    });
    if (!phoneCheck.ok) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }
    const normPhone = phoneCheck.normalized;
    const roleRaw = sanitizeText(req.body?.role, 30).toUpperCase();
    const role: UserRole = roleRaw === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
    const accountCatRaw = sanitizeText(req.body?.accountCategory, 30).toUpperCase();
    const accountCategory: AccountCategory =
      accountCatRaw === 'ENTREPRISE' ? 'ENTREPRISE' :
      accountCatRaw === 'FOURNISSEUR' ? 'FOURNISSEUR' :
      accountCatRaw === 'VENDEUR' ? 'VENDEUR' : 'EXPERT';
    const profession = sanitizeText(req.body?.profession, 100) || (accountCategory === 'EXPERT' ? 'Expert Polyvalent' : accountCategory);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';

    const catCodeRaw = sanitizeText(req.body?.categoryCode, 10).toUpperCase();
    const catCode: SubscriptionCategoryCode = catCodeRaw === 'A' || catCodeRaw === 'B' ? catCodeRaw : 'C';
    const catMeta = SUBSCRIPTION_CATEGORIES[catCode] || SUBSCRIPTION_CATEGORIES.C;
    const operator = (sanitizeText(req.body?.operator, 40) || 'M-Pesa') as PaymentOperator;
    const resolvedConfig = resolveSubscriptionConfig(db.subscriptionConfig);
    const amountCdf = Number(req.body?.amountCdf) > 0
      ? Math.round(Number(req.body.amountCdf))
      : getSubscriptionPriceForCategory(resolvedConfig, accountCategory, null, catCode);
    const transactionRef = sanitizeText(req.body?.transactionRef, 100) || `ADMIN-ACT-${Date.now().toString(36).toUpperCase()}`;

    if (!name) {
      res.status(400).json({ error: 'Nom et numéro de téléphone valides requis.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const days = catMeta.durationDays;
    const endIso = new Date(Date.now() + days * 86400000).toISOString();
    const prefix =
      accountCategory === 'ENTREPRISE'
        ? 'EN'
        : accountCategory === 'FOURNISSEUR'
          ? 'FO'
          : accountCategory === 'VENDEUR'
            ? 'VD'
            : 'EX';

    const canonicalPhone = phoneCheck.canonical;
    let targetUser = db.users.find(
      (u) => !u.inactiveCleanedAt && u.role !== 'ADMIN' && normalizeKinshasaPhone(u.phone) === normPhone
    );
    let targetProvider = targetUser?.providerId
      ? db.providers.find((p) => p.id === targetUser?.providerId)
      : undefined;

    if (!targetUser) {
      const matricule = generateNextMatricule(prefix);
      targetUser = {
        id: `usr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        email: '',
        phone: canonicalPhone,
        name,
        role,
        matricule,
        province,
        commune,
        suspended: false,
        whatsappVerified: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        passwordHash: hashPassword('123456'),
        secretCodeHash: hashPassword('1234'),
        secretCodeEnc: encryptSecretCode('1234'),
        hasSecretCode: true,
        createdAt: nowIso,
      };
      db.users.push(targetUser);
    } else {
      targetUser.name = name;
      targetUser.phone = canonicalPhone;
      targetUser.role = role;
      targetUser.province = province;
      targetUser.commune = commune;
      targetUser.suspended = false;
    }
    if (Array.isArray(db.registrationDrafts)) {
      db.registrationDrafts = db.registrationDrafts.filter(
        (d) => !(d.phone && normalizeKinshasaPhone(d.phone) === normPhone)
      );
    }

    if (!targetProvider) {
      targetProvider = {
        id: `prv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: targetUser.id,
        accountType: role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
        accountCategory,
        name: targetUser.name,
        phone: targetUser.phone,
        email: targetUser.email || '',
        matricule: targetUser.matricule || generateNextMatricule(prefix),
        profession,
        departmentId: 'dept-01',
        province,
        commune,
        zones: [commune],
        priceCdf: null,
        priceLabel: 'Sur devis',
        description: `${profession} à ${commune}, ${province}`,
        verified: false,
        dispoNow: true,
        idVerified: false,
        verificationTier: 'NIVEAU_1',
        whatsappVerified: true,
        availability: 'Disponible',
        rating: 0,
        reviewCount: 0,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        avatarKey: accountCategory.toLowerCase(),
        realizations: [],
        subscriptionStatus: 'ACTIF',
        subscriptionCategory: catCode,
        subscriptionStartAt: nowIso,
        subscriptionEndAt: endIso,
        activationSource: amountCdf > 0 ? 'ADMIN_MANUAL' : 'MANUEL_BOSS',
        activatedAt: nowIso,
        activatedBy: amountCdf > 0 ? 'Admin NAYOpro (validation manuelle)' : 'Boss NAYOpro',
        createdAt: nowIso,
      };
      db.providers.push(targetProvider);
      targetUser.providerId = targetProvider.id;
    } else {
      targetProvider.accountCategory = accountCategory;
      targetProvider.profession = profession;
      targetProvider.province = province;
      targetProvider.commune = commune;
      targetProvider.subscriptionStatus = 'ACTIF';
      targetProvider.subscriptionCategory = catCode;
      targetProvider.subscriptionStartAt = nowIso;
      targetProvider.subscriptionEndAt = endIso;
      targetProvider.subscriptionRejectionReason = undefined;
      targetProvider.activationSource = amountCdf > 0 ? 'ADMIN_MANUAL' : 'MANUEL_BOSS';
      targetProvider.activatedAt = nowIso;
      targetProvider.activatedBy = amountCdf > 0 ? 'Admin NAYOpro (validation manuelle)' : 'Boss NAYOpro';
      targetProvider.dispoNow = true;
    }

    const payment: SubscriptionPayment = {
      id: `pay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: targetUser.id,
      providerId: targetProvider.id,
      providerName: targetProvider.name,
      accountType: targetUser.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
      accountCategory,
      operator,
      amountCdf,
      currency: 'CDF',
      paidAmount: amountCdf,
      transactionRef,
      status: 'Validé',
      receiptCode: `NAYO-ACT-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`,
      createdAt: nowIso,
      validatedAt: nowIso,
      categoryCode: catCode,
      categoryLabel: catMeta.shortLabel,
      durationDays: days,
      expiresAt: endIso,
      verificationStatus: 'CORRECT',
    };
    db.payments.unshift(payment);

    addAdminLog(
      'Création & Activation Membre Directe',
      `${targetUser.name} (${targetUser.phone}) — ${catMeta.shortLabel} (${amountCdf.toLocaleString('fr-FR')} CDF) jusqu'au ${formatDateTimeExactCongo(endIso)}`
    );
    recordTraceability({
      category: 'ABONNEMENT',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: targetUser.name,
      targetMatricule: targetUser.matricule,
      summary: `Compte créé et activé en direct par l'Admin. ${catMeta.shortLabel} (${amountCdf.toLocaleString('fr-FR')} CDF, Réf ${transactionRef}). Actif jusqu'au ${formatDateTimeExactCongo(endIso)}.`,
      refCode: payment.receiptCode,
    });

    saveDatabase();
    triggerAutomaticBackup('AUTO_PAIEMENT');
    res.status(201).json({
      user: sanitizeUserForAdmin(targetUser),
      provider: targetProvider,
      payment,
      payments: db.payments,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  // GESTION DU JOURNAL DES TENTATIVES BLOQUÉES (Point 11)
  app.patch('/api/admin/blocked-attempts/:id/review', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.blockedAttempts)) db.blockedAttempts = [];
    const attempt = db.blockedAttempts.find((a) => a.id === req.params.id);
    if (!attempt) {
      res.status(404).json({ error: 'Tentative bloquée introuvable.' });
      return;
    }
    attempt.reviewed = true;
    addAdminLog('Tentative Bloquée Marquée Traitée', `${attempt.userName} (${attempt.transactionRef})`);
    saveDatabase();
    res.json({ attempt, blockedAttempts: db.blockedAttempts, logs: db.adminLogs });
  });

  app.post('/api/admin/users/:id/permanent-block', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user || user.role === 'ADMIN') {
      res.status(400).json({ error: 'Action impossible sur cet utilisateur.' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 200) || 'Blocage définitif par Administrateur NAYOpro';
    user.suspended = true;
    invalidateUserSessions(user);
    const normPhone = normalizeKinshasaPhone(user.phone);
    if (!Array.isArray(db.blockedPhones)) db.blockedPhones = [];
    if (normPhone.length >= 8 && !db.blockedPhones.includes(normPhone)) {
      db.blockedPhones.unshift(normPhone);
    }
    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov) {
        prov.subscriptionStatus = 'SUSPENDU';
        prov.dispoNow = false;
      }
      for (const ad of db.billboardAds) {
        if (ad.providerId === user.providerId || ad.linkedUserId === user.id) {
          ad.status = 'SUSPENDUE';
        }
      }
    }
    addAdminLog('Blocage Définitif Téléphone & Compte', `${user.name} (${user.phone}) — ${reason}`);
    recordTraceability({
      category: 'BLOCAGE',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: user.name,
      targetMatricule: user.matricule,
      summary: `Blocage définitif compte & numéro ${user.phone} : ${reason}`,
      refCode: user.matricule,
    });
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      blockedPhones: db.blockedPhones,
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  async function resolveNonAdminMemberOrImportFromFirestore(
    db: DatabaseState,
    rawIdentifier: string
  ): Promise<{
    user: StoredUser | null;
    firestoreMatch: Awaited<ReturnType<typeof lookupFirestoreUserForLogin>>;
    source: 'local' | 'firestore' | 'none';
  }> {
    const cleanRaw = rawIdentifier.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
    const normUpper = normalizeCodeLoginId(cleanRaw);
    const normLower = cleanRaw.toLowerCase();
    const normPhone = normalizeKinshasaPhone(cleanRaw);
    const founderEmail = getEffectiveFounderEmail(db).toLowerCase();

    const isProtectedAdmin = (u?: { role?: string; email?: string; id?: string } | null) =>
      Boolean(
        u &&
          (u.role === 'ADMIN' ||
            u.id === 'usr-admin-owner' ||
            (u.email || '').trim().toLowerCase() === founderEmail)
      );

    const localUser =
      db.users.find(
        (u) =>
          !isProtectedAdmin(u) &&
          (u.id === cleanRaw ||
            (u.matricule && normalizeCodeLoginId(u.matricule) === normUpper) ||
            (u.jobMatricule && normalizeCodeLoginId(u.jobMatricule) === normUpper) ||
            (u.email && cleanRaw.includes('@') && u.email.toLowerCase() === normLower) ||
            (normPhone.length >= 8 && u.phone && normalizeKinshasaPhone(u.phone) === normPhone))
      ) || null;

    const fsUser = await lookupFirestoreUserForLogin(cleanRaw);
    if (fsUser && fsUser.email.toLowerCase() === founderEmail) {
      return { user: null, firestoreMatch: null, source: 'none' };
    }

    if (!localUser && fsUser) {
      const existingById = db.users.find((u) => u.id === fsUser.id);
      if (existingById && isProtectedAdmin(existingById)) {
        return { user: null, firestoreMatch: null, source: 'none' };
      }
      const nowIso = new Date().toISOString();
      const initialCode = /^\d{4}$/.test(fsUser.codeSecret) ? fsUser.codeSecret : '1234';
      const imported: StoredUser = existingById || {
        id: fsUser.id,
        role: fsUser.role,
        name: fsUser.name,
        email: fsUser.email,
        phone: fsUser.phone,
        whatsappVerified: false,
        hasSecretCode: true,
        conditionsAccepted: true,
        conditionsAcceptedAt: nowIso,
        province: fsUser.province,
        commune: fsUser.commune,
        currentProvince: fsUser.province,
        currentCommune: fsUser.commune,
        avatarDataUrl: fsUser.avatarDataUrl,
        companyLogoDataUrl: fsUser.companyLogoDataUrl,
        matricule: normalizeCodeLoginId(fsUser.matricule || normUpper),
        suspended: fsUser.suspended,
        lastActiveAt: nowIso,
        createdAt: nowIso,
        passwordHash: hashPassword(initialCode),
        secretCodeHash: hashPassword(initialCode),
        secretCodeEnc: encryptSecretCode(initialCode),
        sessionVersion: 1,
      };
      if (!existingById) {
        db.users.unshift(imported);
        saveDatabase();
      }
      return { user: imported, firestoreMatch: fsUser, source: 'firestore' };
    }

    return {
      user: localUser,
      firestoreMatch: fsUser,
      source: localUser ? 'local' : 'none',
    };
  }

  app.post('/api/admin/members/test-account/unblock', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.matricule, 160);
    if (!rawIdentifier) {
      res.status(400).json({ error: 'Entrez le Matricule, téléphone ou email du compte test à débloquer.' });
      return;
    }

    const founderEmail = getEffectiveFounderEmail(db).toLowerCase();
    if (rawIdentifier.trim().toLowerCase() === founderEmail) {
      res.status(403).json({ error: 'Le compte Fondateur principal est protégé et ne peut pas être modifié ici.' });
      return;
    }

    const resolved = await resolveNonAdminMemberOrImportFromFirestore(db, rawIdentifier);
    const user = resolved.user;
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: `Compte test introuvable pour « ${normalizeCodeLoginId(rawIdentifier) || rawIdentifier} ».` });
      return;
    }

    user.suspended = false;
    user.inactiveCleanedAt = undefined;
    if (!user.secretCodeHash && resolved.firestoreMatch?.codeSecret && /^\d{4}$/.test(resolved.firestoreMatch.codeSecret)) {
      user.secretCodeHash = hashPassword(resolved.firestoreMatch.codeSecret);
      user.secretCodeEnc = encryptSecretCode(resolved.firestoreMatch.codeSecret);
      user.hasSecretCode = true;
    }

    const normPhone = normalizeKinshasaPhone(user.phone);
    if (Array.isArray(db.blockedPhones) && normPhone.length >= 8) {
      db.blockedPhones = db.blockedPhones.filter((p) => normalizeKinshasaPhone(p) !== normPhone);
    }

    if (user.providerId) {
      const prov = db.providers.find((p) => p.id === user.providerId);
      if (prov && prov.subscriptionStatus === 'SUSPENDU') {
        const hasValidSub = prov.subscriptionEndAt && Date.parse(prov.subscriptionEndAt) > Date.now();
        prov.subscriptionStatus = hasValidSub ? 'ACTIF' : 'EN ATTENTE';
      }
    }

    clearCodeLoginFailuresForUser({ rawIdentifier, user });
    if (normPhone.length >= 8) {
      clearAuthFailures(`login::${normPhone}`);
    }

    const exactMatricule = normalizeCodeLoginId(user.matricule || user.jobMatricule || rawIdentifier);
    addAdminLog('Déblocage Compte Test', `${user.name} (${exactMatricule || user.email || user.id})`);
    saveDatabase();

    res.json({
      ok: true,
      found: true,
      unblocked: true,
      failureCount: 0,
      attemptsRemaining: CODE_MAX_FAILURES,
      exactMatricule,
      source: resolved.source,
      user: sanitizeUserForAdmin(user),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/members/test-account/inspect-secret', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.matricule, 160);
    if (!rawIdentifier) {
      res.status(400).json({ error: 'Entrez le Matricule, téléphone ou email du compte test.' });
      return;
    }

    const founderEmail = getEffectiveFounderEmail(db).toLowerCase();
    if (rawIdentifier.trim().toLowerCase() === founderEmail) {
      res.status(403).json({ error: 'Accès refusé pour le compte Fondateur principal.' });
      return;
    }

    const resolved = await resolveNonAdminMemberOrImportFromFirestore(db, rawIdentifier);
    const user = resolved.user;
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: `Compte introuvable dans la base et Firestore pour « ${normalizeCodeLoginId(rawIdentifier) || rawIdentifier} ».` });
      return;
    }

    const localVisibleCode = decryptSecretCode(user.secretCodeEnc) || '';
    const firestoreCode =
      resolved.firestoreMatch?.codeSecret && /^\d{4}$/.test(resolved.firestoreMatch.codeSecret)
        ? resolved.firestoreMatch.codeSecret
        : '';
    const effectiveSecretCode = localVisibleCode || firestoreCode;
    if (!user.secretCodeEnc && firestoreCode) {
      user.secretCodeHash = hashPassword(firestoreCode);
      user.secretCodeEnc = encryptSecretCode(firestoreCode);
      user.hasSecretCode = true;
      saveDatabase();
    }

    const failureStats = getCodeLoginFailureStatsForUser({ rawIdentifier, user });
    const exactMatricule = normalizeCodeLoginId(user.matricule || user.jobMatricule || resolved.firestoreMatch?.matricule || rawIdentifier);

    res.json({
      found: true,
      userId: user.id,
      name: user.name,
      exactMatricule,
      email: user.email || resolved.firestoreMatch?.email || '',
      phone: user.phone || resolved.firestoreMatch?.phone || '',
      status: user.suspended ? 'BLOQUÉ' : resolved.firestoreMatch ? 'ACTIF / FIRESTORE' : 'ACTIF',
      suspended: Boolean(user.suspended),
      secretCode: effectiveSecretCode,
      failureCount: failureStats.failureCount,
      locked: failureStats.locked,
      attemptsRemaining: failureStats.attemptsRemaining,
      source: resolved.firestoreMatch ? 'firestore+serveur' : 'serveur',
      user: sanitizeUserForAdmin(user),
    });
  });

  app.post('/api/admin/members/:id/reset-code', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const resolved = await resolveNonAdminMemberOrImportFromFirestore(db, req.params.id);
    const user = resolved.user;
    if (!user || user.role === 'ADMIN') {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const requested = sanitizeText(req.body?.newCode, 10).replace(/\s+/g, '');
    const newCode = /^\d{4}$/.test(requested) ? requested : String(crypto.randomInt(1000, 10000));
    user.secretCodeHash = hashPassword(newCode);
    user.secretCodeEnc = encryptSecretCode(newCode);
    user.hasSecretCode = true;
    user.suspended = false;
    user.inactiveCleanedAt = undefined;
    invalidateUserSessions(user);
    clearCodeLoginFailuresForUser({ rawIdentifier: req.params.id, user });
    const exactMatricule = normalizeCodeLoginId(user.matricule || user.jobMatricule || req.params.id);
    addAdminLog('Réinitialisation Code Secret Membre', `${user.name} (${exactMatricule || user.phone})`);
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      newCode,
      exactMatricule,
      failureCount: 0,
      attemptsRemaining: CODE_MAX_FAILURES,
      logs: db.adminLogs,
    });
  });

  app.get('/api/admin/members/:id/dossier', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const photoRep = repairMemberPhotos(db);
    if (photoRep.repairedCount > 0) {
      saveDatabase(db);
    }
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    const normMat = (user.matricule || '').trim().toUpperCase();
    const provider =
      (user.providerId ? db.providers.find((p) => p.id === user.providerId) : undefined) ||
      db.providers.find((p) => p.userId === user.id) ||
      (normMat ? db.providers.find((p) => p.matricule && p.matricule.trim().toUpperCase() === normMat) : undefined) ||
      null;
    const quotes = db.quotes.filter((q) => q.clientId === user.id || (provider && q.providerId === provider.id));
    const invoices = (db.invoices || []).filter((inv) => inv.clientId === user.id || (provider && inv.providerId === provider.id));
    const conversations = db.conversations.filter((c) => c.clientUserId === user.id || c.partnerUserId === user.id);
    const ads = resolveBillboardAds(db, false).filter(
      (a) => a.linkedUserId === user.id || (provider && a.providerId === provider.id)
    );
    const reviews = provider ? db.reviews.filter((r) => r.providerId === provider.id) : db.reviews.filter((r) => r.clientId === user.id);
    const traceability = (db.traceabilityJournal || []).filter(
      (t) =>
        t.actorUserId === user.id ||
        (user.matricule && (t.actorMatricule === user.matricule || t.targetMatricule === user.matricule))
    );
    res.json({
      user: sanitizeUserForAdmin(user),
      provider,
      quotes,
      invoices,
      conversations,
      ads,
      reviews,
      traceability,
    });
  });

  // ADMIN DEVIS & FACTURES & PRODUITS & ESPACE RÉPONSE & PARAMÈTRES SITE
  app.post('/api/admin/quotes', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const clientId = sanitizeText(req.body?.clientId, 80);
    const providerId = sanitizeText(req.body?.providerId, 80);
    const client = db.users.find((u) => u.id === clientId);
    const provider = db.providers.find((p) => p.id === providerId);
    const service = sanitizeText(req.body?.service, 140);
    const details = sanitizeText(req.body?.details, 600);
    const budgetCdf = sanitizeText(req.body?.budgetCdf, 60) || 'À discuter';
    const province = sanitizeText(req.body?.province, 60) || client?.province || provider?.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || client?.commune || provider?.commune || 'Gombe';
    if (!service || !details) {
      res.status(400).json({ error: 'Service et détails requis pour créer le devis.' });
      return;
    }
    const quoteNumber = generateNextMatricule('DEV');
    const quote: QuoteRequest = {
      id: `qt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      quoteNumber,
      clientId: client?.id || 'admin-direct',
      clientName: client?.name || sanitizeText(req.body?.clientName, 80) || 'Client NAYOpro',
      clientMatricule: client?.matricule || 'NAYO-CL-ADMIN',
      clientPhone: client?.phone || sanitizeText(req.body?.clientPhone, 40) || ADMIN_SUPPORT_PHONE,
      providerId: provider?.id || 'admin-founder',
      providerName: provider?.name || 'Direction NAYOpro',
      providerMatricule: provider?.matricule || 'NAYO-PRO',
      service,
      province,
      commune,
      address: `${province} · ${commune}`,
      details,
      desiredDate: sanitizeText(req.body?.desiredDate, 30) || new Date().toISOString().slice(0, 10),
      budgetCdf,
      status: 'En attente',
      createdAt: new Date().toISOString(),
    };
    db.quotes.unshift(quote);
    addAdminLog('Création Devis Administrateur', `${quoteNumber} — ${service}`);
    saveDatabase();
    res.status(201).json({ quote, quotes: db.quotes, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/quotes/:id/archive', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!quote) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    quote.archived = typeof req.body?.archived === 'boolean' ? req.body.archived : !quote.archived;
    addAdminLog(quote.archived ? 'Archivage Devis' : 'Désarchivage Devis', quote.quoteNumber || quote.id);
    saveDatabase();
    res.json({ quote, quotes: db.quotes, logs: db.adminLogs });
  });

  app.post('/api/admin/quotes/:id/convert-invoice', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const quote = db.quotes.find((q) => q.id === req.params.id);
    if (!quote) {
      res.status(404).json({ error: 'Devis introuvable.' });
      return;
    }
    if (quote.invoiceId) {
      const existing = (db.invoices || []).find((inv) => inv.id === quote.invoiceId);
      if (existing) {
        res.json({ quote, invoice: existing, invoices: db.invoices, quotes: db.quotes, stats: computePlatformStats(), logs: db.adminLogs });
        return;
      }
    }
    const client = db.users.find((u) => u.id === quote.clientId);
    const provider = db.providers.find((p) => p.id === quote.providerId);
    const quantity = Math.max(1, Number(req.body?.quantity) || quote.proposal?.quantity || 1);
    const parsedBudget = Number(String(quote.budgetCdf || '').replace(/[^\d]/g, '')) || 0;
    const explicitAmount = Number(req.body?.amountCdf);
    const amountCdf = Math.round(
      Number.isFinite(explicitAmount) && explicitAmount > 0
        ? explicitAmount
        : quote.proposal?.totalCdf || parsedBudget || 50000
    );
    const unitPriceCdf = quote.proposal?.unitPriceCdf || Math.round(amountCdf / quantity);
    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Cash') as InvoiceRecord['paymentMethod'];

    const invoiceNumber = generateNextMatricule('FAC');
    const invoice: InvoiceRecord = {
      id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      quoteId: quote.id,
      clientId: quote.clientId,
      clientName: client?.name || quote.clientName || 'Client NAYOpro',
      clientMatricule: client?.matricule || quote.clientMatricule || 'NAYO-CL',
      clientPhone: client?.phone || quote.clientPhone || ADMIN_SUPPORT_PHONE,
      providerId: quote.providerId,
      providerName: provider?.name || quote.providerName || 'Direction NAYOpro',
      providerMatricule: provider?.matricule || quote.providerMatricule || 'NAYO-PRO',
      providerPhone: provider?.phone || ADMIN_SUPPORT_PHONE,
      service: quote.service,
      description: quote.proposal?.description || quote.details || quote.service,
      quantity,
      unitPriceCdf,
      amountCdf,
      currency: 'CDF',
      paymentMethod,
      tvaApplicable: false,
      beforePhotos: quote.photosDataUrls || [],
      afterPhotos: [],
      locked: true,
      disputeFlagged: false,
      archived: false,
      createdAt: new Date().toISOString(),
    };
    db.invoices.unshift(invoice);
    quote.invoiceId = invoice.id;
    quote.locked = true;
    quote.status = 'Acceptée';

    addAdminLog('Transformation Devis -> Facture 1-Clic', `${quote.quoteNumber || quote.id} -> ${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF)`);
    recordTraceability({
      category: 'FACTURE',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: invoice.clientName,
      targetMatricule: invoice.clientMatricule,
      summary: `Devis ${quote.quoteNumber || quote.id} transformé en Facture ${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF).`,
      refCode: invoiceNumber,
    });
    saveDatabase();
    res.status(201).json({ quote, invoice, invoices: db.invoices, quotes: db.quotes, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/invoices', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const clientId = sanitizeText(req.body?.clientId, 80);
    const providerId = sanitizeText(req.body?.providerId, 80);
    const client = db.users.find((u) => u.id === clientId);
    const provider = db.providers.find((p) => p.id === providerId);
    const service = sanitizeText(req.body?.service, 140);
    const description = sanitizeText(req.body?.description, 500) || service;
    const quantity = Math.max(1, Number(req.body?.quantity) || 1);
    const amountCdf = Math.round(Number(req.body?.amountCdf) || 0);
    const unitPriceCdf = Math.round(Number(req.body?.unitPriceCdf) || (amountCdf > 0 ? amountCdf / quantity : 0));
    const paymentMethod = (sanitizeText(req.body?.paymentMethod, 40) || 'Cash') as InvoiceRecord['paymentMethod'];
    if (!service || amountCdf <= 0) {
      res.status(400).json({ error: 'Service et montant en CDF valides requis.' });
      return;
    }
    const invoiceNumber = generateNextMatricule('FAC');
    const invoice: InvoiceRecord = {
      id: `fac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      invoiceNumber,
      clientId: client?.id || 'admin-direct',
      clientName: client?.name || sanitizeText(req.body?.clientName, 80) || 'Client NAYOpro',
      clientMatricule: client?.matricule || 'NAYO-CL-ADMIN',
      clientPhone: client?.phone || sanitizeText(req.body?.clientPhone, 40) || ADMIN_SUPPORT_PHONE,
      providerId: provider?.id || 'admin-founder',
      providerName: provider?.name || 'NAYOpro Officiel',
      providerMatricule: provider?.matricule || 'NAYO-PRO',
      providerPhone: provider?.phone || ADMIN_SUPPORT_PHONE,
      service,
      description,
      quantity,
      unitPriceCdf,
      amountCdf,
      currency: 'CDF',
      paymentMethod,
      tvaApplicable: false,
      beforePhotos: [],
      afterPhotos: [],
      locked: true,
      disputeFlagged: false,
      archived: false,
      createdAt: new Date().toISOString(),
    };
    db.invoices.unshift(invoice);
    recordTraceability({
      category: 'FACTURE',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: invoice.clientName,
      targetMatricule: invoice.clientMatricule,
      summary: `Facture officielle ${invoiceNumber} créée par Administrateur (${amountCdf.toLocaleString('fr-FR')} CDF — TVA non applicable).`,
      refCode: invoiceNumber,
    });
    addAdminLog('Création Facture Officielle', `${invoiceNumber} (${amountCdf.toLocaleString('fr-FR')} CDF)`);
    saveDatabase();
    res.status(201).json({ invoice, invoices: db.invoices, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/invoices/:id/archive', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const invoice = (db.invoices || []).find((inv) => inv.id === req.params.id);
    if (!invoice) {
      res.status(404).json({ error: 'Facture introuvable.' });
      return;
    }
    invoice.archived = typeof req.body?.archived === 'boolean' ? req.body.archived : !invoice.archived;
    addAdminLog(invoice.archived ? 'Archivage Facture' : 'Désarchivage Facture', invoice.invoiceNumber);
    saveDatabase();
    res.json({ invoice, invoices: db.invoices, logs: db.adminLogs });
  });

  // ADMIN COMMANDES MATÉRIAUX (NAYO-CMD-XXX)
  app.patch('/api/admin/material-orders/:id/status', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const order = (db.materialOrders || []).find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Commande matériaux introuvable.' });
      return;
    }
    const allowedStatuses: MaterialOrderStatus[] = ['EN ATTENTE', 'EN PRÉPARATION', 'EN LIVRAISON', 'LIVRÉE', 'ANNULÉE'];
    const rawStatus = sanitizeText(req.body?.status, 30).toUpperCase() as MaterialOrderStatus;
    if (!allowedStatuses.includes(rawStatus)) {
      res.status(400).json({ error: 'Statut commande invalide.' });
      return;
    }
    order.status = rawStatus;
    order.updatedAt = new Date().toISOString();
    order.whatsappAlertSentAt = order.updatedAt;
    order.whatsappAlertMessage = `Bonjour ${order.clientName}, votre commande NAYOpro ${order.orderNumber || order.id} (${order.quantity}x ${order.materialName} — ${order.totalCdf.toLocaleString('fr-FR')} CDF) est maintenant : ${rawStatus}.`;

    addAdminLog('Mise à jour Commande Matériaux', `${order.orderNumber || order.id} -> ${rawStatus}`);
    recordTraceability({
      category: 'DEVIS',
      actorName: 'Administrateur NAYOpro',
      actorMatricule: 'ADMIN-NAYO',
      targetName: order.clientName,
      targetMatricule: order.clientMatricule || order.orderNumber,
      province: order.province,
      commune: order.commune,
      summary: `Commande ${order.orderNumber || order.id} passée à ${rawStatus}.`,
      refCode: order.orderNumber || order.id,
    });
    saveDatabase();
    res.json({ order, materialOrders: db.materialOrders, stats: computePlatformStats(), logs: db.adminLogs });
  });

  // ADMIN LOCATION D'ENGINS (GRUE, BÉTONNIÈRE, CAMION BENNE, TRACTEUR, GROUPE ÉLECTROGÈNE)
  app.post('/api/admin/machinery', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 120);
    const category = (sanitizeText(req.body?.category, 40) || 'Autre Engin') as MachineryItem['category'];
    const pricePerDayCdf = Math.round(Number(req.body?.pricePerDayCdf) || 0);
    const pricePerHourCdf = Math.round(Number(req.body?.pricePerHourCdf) || Math.round(pricePerDayCdf / 6));
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const description = sanitizeText(req.body?.description, 300) || undefined;
    const photoDataUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const operatorIncluded = Boolean(req.body?.operatorIncluded);
    if (!name || pricePerDayCdf <= 0) {
      res.status(400).json({ error: "Nom de l'engin et prix/jour en CDF requis." });
      return;
    }
    const item: MachineryItem = {
      id: `eng-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      name,
      category,
      pricePerDayCdf,
      pricePerHourCdf,
      province,
      commune,
      status: 'DISPO',
      description,
      photoDataUrl,
      operatorIncluded,
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.machineryFleet)) db.machineryFleet = [];
    db.machineryFleet.unshift(item);
    addAdminLog('Ajout Engin Flotte', `${name} (${pricePerDayCdf.toLocaleString('fr-FR')} CDF/j)`);
    saveDatabase();
    res.status(201).json({ machinery: item, machineryFleet: db.machineryFleet, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/machinery/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const machine = (db.machineryFleet || []).find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 120)) machine.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.category === 'string' && sanitizeText(req.body.category, 40)) machine.category = sanitizeText(req.body.category, 40) as MachineryItem['category'];
    if (Number(req.body?.pricePerDayCdf) > 0) machine.pricePerDayCdf = Math.round(Number(req.body.pricePerDayCdf));
    if (Number(req.body?.pricePerHourCdf) > 0) machine.pricePerHourCdf = Math.round(Number(req.body.pricePerHourCdf));
    if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) machine.commune = sanitizeText(req.body.commune, 60);
    if (typeof req.body?.status === 'string') {
      const s = sanitizeText(req.body.status, 20).toUpperCase();
      if (s === 'DISPO' || s === 'LOUÉ' || s === 'EN MAINTENANCE') machine.status = s;
    }
    if (req.body?.photoDataUrl) {
      const safe = isSafeAttachmentDataUrl(req.body.photoDataUrl);
      if (safe) machine.photoDataUrl = safe;
    }
    addAdminLog('Mise à jour Engin', `${machine.name} (${machine.status})`);
    saveDatabase();
    res.json({ machinery: machine, machineryFleet: db.machineryFleet, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.delete('/api/admin/machinery/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = (db.machineryFleet || []).findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    const [removed] = db.machineryFleet.splice(idx, 1);
    addAdminLog('Suppression Engin', removed.name);
    saveDatabase();
    res.json({ ok: true, machineryFleet: db.machineryFleet, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/machinery/:id/rent', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const machine = (db.machineryFleet || []).find((m) => m.id === req.params.id);
    if (!machine) {
      res.status(404).json({ error: 'Engin introuvable.' });
      return;
    }
    if (machine.status === 'EN MAINTENANCE') {
      res.status(400).json({ error: 'Impossible de louer un engin actuellement en maintenance.' });
      return;
    }
    const startDate = sanitizeText(req.body?.startDate, 20);
    const endDate = sanitizeText(req.body?.endDate, 20);
    const clientId = sanitizeText(req.body?.clientId, 80);
    const client = clientId ? db.users.find((u) => u.id === clientId) : undefined;
    const clientName = client?.name || sanitizeText(req.body?.clientName, 100);
    const clientPhone = client?.phone || sanitizeText(req.body?.clientPhone, 40);
    const province = sanitizeText(req.body?.province, 60) || client?.province || machine.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || client?.commune || machine.commune;
    const notes = sanitizeText(req.body?.notes, 240) || undefined;

    if (!/^\d{4}-\d{2}-\d{2}$/.test(startDate) || !/^\d{4}-\d{2}-\d{2}$/.test(endDate) || endDate < startDate) {
      res.status(400).json({ error: 'Dates de location invalides (Début <= Fin).' });
      return;
    }
    if (!clientName || normalizeKinshasaPhone(clientPhone).length < 8) {
      res.status(400).json({ error: 'Client et numéro WhatsApp valides requis.' });
      return;
    }
    const conflict = (db.machineryRentals || []).find(
      (r) => r.machineryId === machine.id && r.status === 'EN COURS' && r.startDate <= endDate && r.endDate >= startDate
    );
    if (conflict) {
      res.status(409).json({
        error: `Conflit détecté : ${machine.name} est déjà loué (${conflict.rentalNumber}) du ${conflict.startDate} au ${conflict.endDate}.`,
      });
      return;
    }
    const startMs = Date.parse(`${startDate}T00:00:00Z`);
    const endMs = Date.parse(`${endDate}T00:00:00Z`);
    const totalDays = Math.max(1, Math.round((endMs - startMs) / 86400000) + 1);
    const totalCdf = Math.round(Number(req.body?.totalCdf) || totalDays * machine.pricePerDayCdf);
    const rentalNumber = generateNextMatricule('LOC');

    const rental: MachineryRental = {
      id: `loc-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      rentalNumber,
      machineryId: machine.id,
      machineryName: machine.name,
      clientUserId: client?.id,
      clientName,
      clientMatricule: client?.matricule,
      clientPhone,
      startDate,
      endDate,
      totalDays,
      totalCdf,
      province,
      commune,
      notes,
      status: 'EN COURS',
      createdAt: new Date().toISOString(),
    };
    if (!Array.isArray(db.machineryRentals)) db.machineryRentals = [];
    db.machineryRentals.unshift(rental);
    machine.status = 'LOUÉ';
    addAdminLog('Location Engin Confirmée', `${rentalNumber} · ${machine.name} -> ${clientName} (${startDate} / ${endDate})`);
    saveDatabase();
    res.status(201).json({
      rental,
      machinery: machine,
      machineryFleet: db.machineryFleet,
      machineryRentals: db.machineryRentals,
      machineryExpiryAlerts: getMachineryExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/machinery-rentals/:id/return', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rental = (db.machineryRentals || []).find((r) => r.id === req.params.id);
    if (!rental) {
      res.status(404).json({ error: 'Location engin introuvable.' });
      return;
    }
    rental.status = 'TERMINÉE';
    rental.returnedAt = new Date().toISOString();
    const machine = (db.machineryFleet || []).find((m) => m.id === rental.machineryId);
    if (machine) {
      const stillActive = (db.machineryRentals || []).some(
        (r) => r.machineryId === machine.id && r.id !== rental.id && r.status === 'EN COURS'
      );
      if (!stillActive && machine.status === 'LOUÉ') {
        machine.status = 'DISPO';
      }
    }
    addAdminLog('Retour Engin Flotte', `${rental.rentalNumber} · ${rental.machineryName}`);
    saveDatabase();
    res.json({
      rental,
      machineryFleet: db.machineryFleet,
      machineryRentals: db.machineryRentals,
      machineryExpiryAlerts: getMachineryExpiryAlerts(db),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/materials', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const name = sanitizeText(req.body?.name, 120);
    const category = sanitizeText(req.body?.category, 60) || 'Matériaux';
    const unit = sanitizeText(req.body?.unit, 40) || 'Unité';
    const priceCdf = Math.round(Number(req.body?.priceCdf) || 0);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const sellerId = sanitizeText(req.body?.sellerId, 80) || db.providers.find((p) => p.accountCategory === 'VENDEUR')?.id || 'ven-1';
    const seller = db.providers.find((p) => p.id === sellerId);
    const supplier = sanitizeText(req.body?.supplier, 100) || seller?.name || 'Dépôt Officiel NAYOpro';
    const sellerPhone = sanitizeText(req.body?.sellerPhone || req.body?.whatsapp, 40) || seller?.phone || ADMIN_SUPPORT_PHONE;
    const photoDataUrl =
      isSafeRemoteMediaUrl(req.body?.photoUrl) ||
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const videoUrl =
      isSafeRemoteMediaUrl(req.body?.videoUrl) ||
      isSafeRemoteMediaUrl(req.body?.videoDataUrl) ||
      isSafeMediaDataUrl(req.body?.videoDataUrl);
    const description = sanitizeText(req.body?.description, 300) || `Disponible à ${commune} (${province}).`;
    const visualRaw = sanitizeText(req.body?.visualKey, 20) as MaterialVisualKey;
    const mcRaw = sanitizeText(req.body?.marketCategory, 40);
    const marketCategory: MaterialItem['marketCategory'] =
      mcRaw === 'Location Grue' || mcRaw === 'Boutique' ? mcRaw : 'Matériaux';
    if (!name || priceCdf <= 0) {
      res.status(400).json({ error: 'Nom du produit et prix en CDF valides requis.' });
      return;
    }
    const material: MaterialItem = {
      id: `mat-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      sellerId: seller?.id || sellerId,
      name,
      category,
      unit,
      priceCdf,
      supplier,
      sellerPhone,
      whatsapp: sellerPhone,
      province,
      commune,
      stockCommune: sanitizeText(req.body?.stockCommune, 60) || commune,
      photoDataUrl,
      photoUrl: photoDataUrl,
      videoUrl,
      videoDataUrl: videoUrl,
      visualKey: visualRaw || 'ciment',
      description,
      inStock: typeof req.body?.inStock === 'boolean' ? req.body.inStock : true,
      statut: 'approuve',
      status: 'approuve',
      approved: true,
      visible: typeof req.body?.inStock === 'boolean' ? req.body.inStock : true,
      marketCategory,
      createdAt: new Date().toISOString(),
    };
    db.materials.unshift(material);
    addAdminLog('Ajout Produit Catalogue', `${name} (${priceCdf.toLocaleString('fr-FR')} CDF)`);
    saveDatabase();
    res.status(201).json({ material, materials: db.materials, logs: db.adminLogs });
  });

  app.patch('/api/admin/materials/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const mat = db.materials.find((m) => m.id === req.params.id);
    if (!mat) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 120)) mat.name = sanitizeText(req.body.name, 120);
    if (typeof req.body?.category === 'string' && sanitizeText(req.body.category, 60)) mat.category = sanitizeText(req.body.category, 60);
    if (typeof req.body?.unit === 'string' && sanitizeText(req.body.unit, 40)) mat.unit = sanitizeText(req.body.unit, 40);
    if (Number(req.body?.priceCdf) > 0) mat.priceCdf = Math.round(Number(req.body.priceCdf));
    if (typeof req.body?.supplier === 'string' && sanitizeText(req.body.supplier, 100)) mat.supplier = sanitizeText(req.body.supplier, 100);
    if (typeof req.body?.sellerPhone === 'string' && sanitizeText(req.body.sellerPhone, 40)) {
      mat.sellerPhone = sanitizeText(req.body.sellerPhone, 40);
      mat.whatsapp = mat.sellerPhone;
    }
    if (typeof req.body?.province === 'string' && sanitizeText(req.body.province, 60)) mat.province = sanitizeText(req.body.province, 60);
    if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) {
      mat.commune = sanitizeText(req.body.commune, 60);
      mat.stockCommune = mat.commune;
    }
    if (typeof req.body?.stockCommune === 'string' && sanitizeText(req.body.stockCommune, 60)) {
      mat.stockCommune = sanitizeText(req.body.stockCommune, 60);
    }
    if (typeof req.body?.description === 'string') mat.description = sanitizeText(req.body.description, 300);
    if (typeof req.body?.inStock === 'boolean') mat.inStock = req.body.inStock;
    if (typeof req.body?.approved === 'boolean') mat.approved = req.body.approved;
    if (typeof req.body?.visible === 'boolean') mat.visible = req.body.visible;
    if (typeof req.body?.statut === 'string' && sanitizeText(req.body.statut, 30)) {
      mat.statut = sanitizeText(req.body.statut, 30).toLowerCase();
    }
    if (typeof req.body?.status === 'string' && sanitizeText(req.body.status, 30)) {
      mat.status = sanitizeText(req.body.status, 30).toLowerCase();
    }
    if (typeof req.body?.marketCategory === 'string') {
      const mc = sanitizeText(req.body.marketCategory, 40);
      if (mc === 'Matériaux' || mc === 'Location Grue' || mc === 'Boutique') mat.marketCategory = mc;
    }
    if (req.body?.photoDataUrl === '' || req.body?.photoUrl === '') {
      mat.photoDataUrl = undefined;
      mat.photoUrl = undefined;
    } else if (req.body?.photoDataUrl || req.body?.photoUrl) {
      const safe =
        isSafeRemoteMediaUrl(req.body.photoUrl) ||
        isSafeRemoteMediaUrl(req.body.photoDataUrl) ||
        isSafeAttachmentDataUrl(req.body.photoDataUrl);
      if (safe) {
        mat.photoDataUrl = safe;
        mat.photoUrl = safe;
      }
    }
    if (req.body?.videoUrl === '' || req.body?.videoDataUrl === '') {
      mat.videoUrl = undefined;
      mat.videoDataUrl = undefined;
    } else if (req.body?.videoUrl || req.body?.videoDataUrl) {
      const safeVid =
        isSafeRemoteMediaUrl(req.body.videoUrl) ||
        isSafeRemoteMediaUrl(req.body.videoDataUrl) ||
        isSafeMediaDataUrl(req.body.videoDataUrl);
      if (safeVid) {
        mat.videoUrl = safeVid;
        mat.videoDataUrl = safeVid;
      }
    }
    addAdminLog('Modification Produit Catalogue', mat.name);
    saveDatabase();
    res.json({ material: mat, materials: db.materials, logs: db.adminLogs });
  });

  app.delete('/api/admin/materials/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.materials.findIndex((m) => m.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Produit introuvable.' });
      return;
    }
    const [removed] = db.materials.splice(idx, 1);
    addAdminLog('Suppression Produit Catalogue', removed.name);
    saveDatabase();
    res.json({ ok: true, materials: db.materials, logs: db.adminLogs });
  });

  app.post('/api/admin/espace/:id/reply', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const post = (db.espacePosts || []).find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Publication Espace NAYO introuvable.' });
      return;
    }
    const text = sanitizeText(req.body?.text, 500);
    if (!text) {
      res.status(400).json({ error: 'Écrivez votre réponse administrative.' });
      return;
    }
    post.comments.push({
      id: `ec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: 'usr-admin-owner',
      authorName: 'Administrateur NAYOpro',
      authorMatricule: 'ADMIN-NAYO',
      text,
      isAdmin: true,
      createdAt: new Date().toISOString(),
    });
    addAdminLog('Réponse Administrateur Espace NAYO', `${post.title} : ${text.slice(0, 60)}`);
    saveDatabase();
    res.status(201).json({ post, espacePosts: db.espacePosts, logs: db.adminLogs });
  });

  app.patch('/api/admin/site-settings', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const prev = { ...db.siteSettings };
    const nextSite = { ...db.siteSettings };
    if (typeof req.body?.siteName === 'string' && sanitizeText(req.body.siteName, 40)) {
      nextSite.siteName = sanitizeText(req.body.siteName, 40);
    }
    if (typeof req.body?.primaryColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(req.body.primaryColor.trim())) {
      nextSite.primaryColor = req.body.primaryColor.trim();
    }
    if (typeof req.body?.accentColor === 'string' && /^#[0-9A-Fa-f]{6}$/.test(req.body.accentColor.trim())) {
      nextSite.accentColor = req.body.accentColor.trim();
    }
    if (typeof req.body?.heroTitle === 'string' && sanitizeText(req.body.heroTitle, 140)) {
      nextSite.heroTitle = sanitizeText(req.body.heroTitle, 140);
    }
    if (typeof req.body?.heroSubtitle === 'string' && sanitizeText(req.body.heroSubtitle, 140)) {
      const nextSub = sanitizeText(req.body.heroSubtitle, 140);
      nextSite.heroSubtitle = nextSub.toLowerCase().startsWith('oza na posa ya moto ya musala')
        ? 'Trouvez un expert vérifié, matériaux ou emploi près de chez vous.'
        : nextSub;
    }
    if (typeof req.body?.supportWhatsapp === 'string' && sanitizeText(req.body.supportWhatsapp, 40)) {
      nextSite.supportWhatsapp = sanitizeText(req.body.supportWhatsapp, 40);
    }
    if (typeof req.body?.invoiceCompanyName === 'string' && sanitizeText(req.body.invoiceCompanyName, 80)) {
      nextSite.invoiceCompanyName = sanitizeText(req.body.invoiceCompanyName, 80);
    }
    if (typeof req.body?.invoiceAddress === 'string' && sanitizeText(req.body.invoiceAddress, 140)) {
      nextSite.invoiceAddress = sanitizeText(req.body.invoiceAddress, 140);
    }
    if (typeof req.body?.invoiceWhatsapp === 'string' && sanitizeText(req.body.invoiceWhatsapp, 40)) {
      nextSite.invoiceWhatsapp = sanitizeText(req.body.invoiceWhatsapp, 40);
    }
    if (typeof req.body?.invoiceSignatureLabel === 'string' && sanitizeText(req.body.invoiceSignatureLabel, 80)) {
      nextSite.invoiceSignatureLabel = sanitizeText(req.body.invoiceSignatureLabel, 80);
    }
    if (req.body?.invoiceStampDataUrl === '') {
      nextSite.invoiceStampDataUrl = undefined;
    } else if (req.body?.invoiceStampDataUrl) {
      const safeStamp = isSafeAttachmentDataUrl(req.body.invoiceStampDataUrl);
      if (safeStamp) nextSite.invoiceStampDataUrl = safeStamp;
    }
    if (Number(req.body?.price1WeekCdf) >= 1000) nextSite.price1WeekCdf = Math.round(Number(req.body.price1WeekCdf));
    if (Number(req.body?.price1MonthCdf) >= 1000) {
      nextSite.price1MonthCdf = Math.round(Number(req.body.price1MonthCdf));
    }
    if (Number(req.body?.price3MonthsCdf) >= 1000) nextSite.price3MonthsCdf = Math.round(Number(req.body.price3MonthsCdf));
    if (Number(req.body?.inactivityDays) >= 15 && Number(req.body?.inactivityDays) <= 365) {
      nextSite.inactivityDays = Math.round(Number(req.body.inactivityDays));
    }
    if (Number(req.body?.temps_veille_secondes) >= 10 && Number(req.body?.temps_veille_secondes) <= 3600) {
      nextSite.temps_veille_secondes = Math.round(Number(req.body.temps_veille_secondes));
    }
    if (typeof req.body?.mapEnabled === 'boolean') nextSite.mapEnabled = req.body.mapEnabled;
    if (typeof req.body?.sosEnabled === 'boolean') nextSite.sosEnabled = req.body.sosEnabled;
    if (req.body?.logoDataUrl === '') {
      nextSite.logoDataUrl = undefined;
    } else if (req.body?.logoDataUrl) {
      const safeLogo = isSafeAttachmentDataUrl(req.body.logoDataUrl);
      if (safeLogo) nextSite.logoDataUrl = safeLogo;
    }

    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const actor = extractR32ActorFromRequest(req);
    const nowIso = new Date().toISOString();
    const cleanPayload: Record<string, unknown> = {
      ...nextSite,
      updatedAt: nowIso,
      updatedBy: actor.name,
    };
    if (!nextSite.logoDataUrl) delete cleanPayload.logoDataUrl;
    if (!nextSite.invoiceStampDataUrl) delete cleanPayload.invoiceStampDataUrl;

    const commitRes = await commitR32DocsWithAudit({
      primaryCollection: 'parametres',
      primaryDocId: 'site_settings',
      primaryPayload: cleanPayload,
      settingKey: 'site_settings',
      settingLabel: 'Paramètres généraux du site',
      oldValue: `${prev.siteName} · 1m=${prev.price1MonthCdf} CDF · Veille=${prev.temps_veille_secondes ?? 30}s`,
      newValue: `${nextSite.siteName} · 1m=${nextSite.price1MonthCdf} CDF · Veille=${nextSite.temps_veille_secondes ?? 30}s`,
      actor,
      source: 'admin_site_settings_patch',
      firebaseIdToken,
    });

    if (!commitRes.ok) {
      res.status(commitRes.httpStatus || 503).json({
        error: commitRes.error || 'Enregistrement Firestore non confirmé.',
        code: commitRes.code,
        firestoreConfirmed: false,
      });
      return;
    }

    db.siteSettings = nextSite;
    db.subscriptionConfig.monthlyPriceCdf = nextSite.price1MonthCdf;
    addAdminLog('Mise à jour Paramètres du Site (Firestore)', `${nextSite.siteName} · 1m=${nextSite.price1MonthCdf} CDF`);
    saveDatabase();
    res.json({
      siteSettings: db.siteSettings,
      subscriptionConfig: db.subscriptionConfig,
      logs: db.adminLogs,
      firestoreConfirmed: true,
      confirmedAtIso: commitRes.confirmedAtIso,
      kinshasaTime: commitRes.kinshasaTime,
      auditEntry: commitRes.auditEntry,
    });
  });

  // GESTION ADMIN DES DEMANDES PHOTO PROBLÈME
  app.patch('/api/admin/problem-requests/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const item = (db.problemRequests || []).find((p) => p.id === req.params.id);
    if (!item) {
      res.status(404).json({ error: 'Demande Photo Problème introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase();
    const adminNote = sanitizeText(req.body?.adminNote, 300) || undefined;
    const assignedProviderId = sanitizeText(req.body?.assignedProviderId, 80);

    if (action === 'ASSIGN') {
      const prov = db.providers.find((p) => p.id === assignedProviderId);
      if (!prov) {
        res.status(404).json({ error: 'Expert sélectionné introuvable.' });
        return;
      }
      item.status = "ENVOYÉ À L'EXPERT";
      item.assignedProviderId = prov.id;
      item.assignedProviderName = prov.name;
      item.assignedProviderMatricule = prov.matricule;
      if (adminNote) item.adminNote = adminNote;

      let createdQuote: QuoteRequest | undefined;
      if (req.body?.createQuote) {
        const quoteNumber = generateNextMatricule('DEV');
        const newQuote: QuoteRequest = {
          id: `qt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          quoteNumber,
          clientId: item.clientUserId || 'photo-problem-client',
          clientName: item.clientName || item.userName || 'Client NAYOpro',
          clientMatricule: item.clientMatricule || item.requestNumber,
          clientPhone: item.whatsapp,
          providerId: prov.id,
          providerName: prov.name,
          providerMatricule: prov.matricule,
          service: `${item.departmentLabel} (Photo Problème)`,
          province: item.province,
          commune: item.commune,
          address: `${item.province} · ${item.commune}`,
          details: item.description,
          photosDataUrls: item.photosDataUrls,
          desiredDate: new Date().toISOString().slice(0, 10),
          budgetCdf: 'À discuter',
          status: 'En attente',
          createdAt: new Date().toISOString(),
        };
        createdQuote = newQuote;
        db.quotes.unshift(newQuote);
      }
      addAdminLog('Envoi Photo Problème à Expert', `${item.requestNumber} -> ${prov.name}`);
      saveDatabase();
      res.json({ problemRequest: item, problemRequests: db.problemRequests, quote: createdQuote, stats: computePlatformStats(), logs: db.adminLogs });
      return;
    }

    if (action === 'RESOLVE') {
      item.status = 'RÉSOLU';
      item.resolvedAt = new Date().toISOString();
      if (adminNote) item.adminNote = adminNote;
      addAdminLog('Photo Problème Résolu', `${item.requestNumber} (${item.commune})`);
    } else if (action === 'REFUSE') {
      item.status = 'REFUSÉ';
      item.resolvedAt = new Date().toISOString();
      if (adminNote) item.adminNote = adminNote;
      addAdminLog('Photo Problème Refusé', `${item.requestNumber} (${item.commune})`);
    } else {
      res.status(400).json({ error: 'Action invalide.' });
      return;
    }

    saveDatabase();
    res.json({ problemRequest: item, problemRequests: db.problemRequests, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/users/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.params.id);
    if (!user) {
      res.status(404).json({ error: 'Membre introuvable.' });
      return;
    }
    if (typeof req.body?.name === 'string' && sanitizeText(req.body.name, 100)) {
      user.name = sanitizeText(req.body.name, 100);
    }
    if (typeof req.body?.phone === 'string') {
      const rawAdminPhone = sanitizeText(req.body.phone, 40);
      if (rawAdminPhone) {
        const phoneCheck = validateStrictPhone(rawAdminPhone, {
          required: false,
          countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
          dialCode: typeof req.body?.dialCode === 'string' ? req.body.dialCode : undefined,
        });
        if (!phoneCheck.ok) {
          res.status(400).json({ error: phoneCheck.error });
          return;
        }
        user.phone = phoneCheck.canonical;
      }
    }
    if (typeof req.body?.email === 'string') {
      user.email = sanitizeText(req.body.email, 120);
    }
    if (typeof req.body?.province === 'string' && sanitizeText(req.body.province, 60)) {
      user.province = sanitizeText(req.body.province, 60);
    }
    if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) {
      user.commune = sanitizeText(req.body.commune, 60);
    }
    if (typeof req.body?.quartier === 'string') user.quartier = sanitizeText(req.body.quartier, 80) || undefined;
    if (typeof req.body?.avenue === 'string') user.avenue = sanitizeText(req.body.avenue, 80) || undefined;
    if (typeof req.body?.parcelNumber === 'string') user.parcelNumber = sanitizeText(req.body.parcelNumber, 40) || undefined;
    if (req.body?.avatarDataUrl === '') {
      user.avatarDataUrl = undefined;
    } else if (req.body?.avatarDataUrl) {
      const safeAvatar =
        isSafeRemoteMediaUrl(req.body.avatarDataUrl) || isSafeAttachmentDataUrl(req.body.avatarDataUrl);
      if (safeAvatar) user.avatarDataUrl = safeAvatar;
    }
    if (typeof req.body?.suspended === 'boolean' && user.role !== 'ADMIN') {
      user.suspended = req.body.suspended;
      if (user.suspended) invalidateUserSessions(user);
    }
    if (typeof req.body?.jobStatus === 'string') {
      const js = sanitizeText(req.body.jobStatus, 20).toUpperCase();
      if (js === 'ACTIF' || js === 'EN ATTENTE') user.jobStatus = js;
    }

    const provider = user.providerId
      ? db.providers.find((p) => p.id === user.providerId || p.userId === user.id) || null
      : null;

    if (provider) {
      provider.name = user.name;
      provider.phone = user.phone;
      provider.whatsapp = user.phone;
      if (user.email) provider.email = user.email;
      if (user.province) provider.province = user.province;
      if (user.commune) {
        provider.commune = user.commune;
        if (!provider.zones.includes(user.commune)) provider.zones.unshift(user.commune);
      }
      if (user.quartier !== undefined) provider.quartier = user.quartier;
      if (user.avatarDataUrl) {
        provider.avatarDataUrl = user.avatarDataUrl;
        provider.photoUrl = user.avatarDataUrl;
      }
      if (typeof req.body?.profession === 'string' && sanitizeText(req.body.profession, 100)) {
        provider.profession = sanitizeText(req.body.profession, 100);
      }
      if (typeof req.body?.departmentId === 'string' && sanitizeText(req.body.departmentId, 40)) {
        provider.departmentId = sanitizeText(req.body.departmentId, 40);
      }
      if (typeof req.body?.accountCategory === 'string') {
        const ac = sanitizeText(req.body.accountCategory, 20).toUpperCase();
        if (ac === 'EXPERT' || ac === 'VENDEUR' || ac === 'FOURNISSEUR' || ac === 'ENTREPRISE') {
          provider.accountCategory = ac;
          provider.accountType = ac === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
        }
      }
      if (req.body?.priceCdf === null) {
        provider.priceCdf = null;
      } else if (Number.isFinite(Number(req.body?.priceCdf)) && Number(req.body.priceCdf) >= 0) {
        provider.priceCdf = Math.round(Number(req.body.priceCdf));
      }
      if (typeof req.body?.priceLabel === 'string') {
        provider.priceLabel = sanitizeText(req.body.priceLabel, 80) || provider.priceLabel;
      }
      if (typeof req.body?.description === 'string') {
        provider.description = sanitizeText(req.body.description, 600);
      }
      if (Array.isArray(req.body?.workPhotos)) {
        provider.workPhotos = (req.body.workPhotos as unknown[])
          .map((u) => isSafeRemoteMediaUrl(u) || isSafeAttachmentDataUrl(u))
          .filter((u): u is string => Boolean(u))
          .slice(0, 6);
      }
      if (req.body?.verificationVideoDataUrl === '') {
        provider.verificationVideoDataUrl = undefined;
      } else if (req.body?.verificationVideoDataUrl) {
        const safeVid =
          isSafeRemoteMediaUrl(req.body.verificationVideoDataUrl) ||
          isSafeMediaDataUrl(req.body.verificationVideoDataUrl);
        if (safeVid) provider.verificationVideoDataUrl = safeVid;
      }
      if (typeof req.body?.verified === 'boolean') {
        provider.verified = req.body.verified;
      }
      if (typeof req.body?.subscriptionStatus === 'string') {
        const st = sanitizeText(req.body.subscriptionStatus, 20).toUpperCase();
        if (st === 'ACTIF' || st === 'INACTIF' || st === 'EN ATTENTE' || st === 'SUSPENDU') {
          provider.subscriptionStatus = st;
        }
      }
    }

    addAdminLog('Modification Complète Membre', `${user.name} (${user.matricule || user.phone})`);
    saveDatabase();
    res.json({
      user: sanitizeUserForAdmin(user),
      provider,
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.delete('/api/admin/users/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const targetId = decodeURIComponent(String(req.params.id || '')).trim();
    const hintPhone = sanitizeText(req.body?.phone || req.query?.phone, 40);
    const hintEmail = sanitizeText(req.body?.email || req.query?.email, 160).toLowerCase();
    const hintProviderId = sanitizeText(req.body?.providerId || req.query?.providerId, 128);
    const hintName = sanitizeText(req.body?.name || req.query?.name, 160);

    const idx = db.users.findIndex((u) => u.id === targetId);
    const user = idx !== -1 ? db.users[idx] : undefined;
    const founderEmail = getEffectiveFounderEmail(db).toLowerCase();
    if (
      user &&
      (user.role === 'ADMIN' ||
        user.id === 'usr-admin-owner' ||
        (user.email || '').trim().toLowerCase() === founderEmail)
    ) {
      res.status(403).json({ error: 'Impossible de supprimer le compte Administrateur NAYOpro.' });
      return;
    }
    if (!user && (targetId === 'usr-admin-owner' || (hintEmail && hintEmail === founderEmail))) {
      res.status(403).json({ error: 'Impossible de supprimer le compte Administrateur NAYOpro.' });
      return;
    }

    const effectivePhone = user?.phone || hintPhone || '';
    const effectiveEmail = (user?.email || hintEmail || '').trim().toLowerCase();
    const normPhone = normalizeKinshasaPhone(effectivePhone);
    const providerId = user?.providerId || hintProviderId || undefined;
    const removedLabel = user
      ? `${user.name} (${user.matricule || user.role} · ${user.phone})`
      : `${hintName || targetId}${effectivePhone ? ` · ${effectivePhone}` : ''} (Firestore)`;

    if (idx !== -1) {
      db.users.splice(idx, 1);
    }
    // Remove any invisible inactiveCleanedAt ghosts matching this deleted user/phone so re-registration is never blocked
    if (normPhone.length >= 8) {
      db.users = db.users.filter(
        (u) => !(u.role !== 'ADMIN' && Boolean(u.inactiveCleanedAt) && normalizeKinshasaPhone(u.phone) === normPhone)
      );
    }

    const matchedProviderIds = new Set<string>();
    if (providerId) matchedProviderIds.add(providerId);
    for (const p of db.providers) {
      if (p.userId === targetId || (providerId && p.id === providerId)) {
        matchedProviderIds.add(p.id);
      }
    }
    if (matchedProviderIds.size > 0) {
      db.providers = db.providers.filter((p) => !matchedProviderIds.has(p.id));
      db.materials = db.materials.filter((m) => !matchedProviderIds.has(m.sellerId));
      db.jobs = db.jobs.filter((j) => !matchedProviderIds.has(j.companyId));
      db.billboardAds = db.billboardAds.filter(
        (a) => !matchedProviderIds.has(a.providerId || '') && a.linkedUserId !== targetId
      );
    } else {
      db.billboardAds = db.billboardAds.filter((a) => a.linkedUserId !== targetId);
    }

    db.applications = db.applications.filter((a) => a.candidateUserId !== targetId);
    db.quotes = db.quotes.filter((q) => q.clientId !== targetId && !matchedProviderIds.has(q.providerId));
    db.conversations = db.conversations.filter((c) => c.clientUserId !== targetId && c.partnerUserId !== targetId);
    if (Array.isArray(db.registrationDrafts) && (normPhone.length >= 8 || effectiveEmail)) {
      db.registrationDrafts = db.registrationDrafts.filter(
        (d) =>
          !(normPhone.length >= 8 && d.phone && normalizeKinshasaPhone(d.phone) === normPhone) &&
          !(effectiveEmail && d.phone?.trim().toLowerCase() === effectiveEmail)
      );
    }

    // Free deleted phone number for clean re-registration (when no other active/suspended non-admin owns it)
    if (Array.isArray(db.blockedPhones) && normPhone.length >= 8) {
      const stillSuspendedNonAdmin = db.users.some(
        (u) => u.role !== 'ADMIN' && u.suspended && !u.inactiveCleanedAt && normalizeKinshasaPhone(u.phone) === normPhone
      );
      if (!stillSuspendedNonAdmin) {
        db.blockedPhones = db.blockedPhones.filter((bp) => normalizeKinshasaPhone(bp) !== normPhone);
      }
    }
    if (normPhone.length >= 8 || effectiveEmail || user?.matricule) {
      const targetUserObj = user || {
        id: targetId,
        phone: effectivePhone,
        email: effectiveEmail,
        matricule: undefined,
      };
      clearCodeLoginFailuresForUser({
        rawIdentifier: effectivePhone || effectiveEmail || targetId,
        user: targetUserObj,
      });
      if (effectiveEmail && effectiveEmail !== effectivePhone) {
        clearCodeLoginFailuresForUser({
          rawIdentifier: effectiveEmail,
          user: targetUserObj,
        });
      }
    }

    if (!Array.isArray(db.deletedUserIds)) db.deletedUserIds = [];
    for (const delId of [targetId, ...Array.from(matchedProviderIds)]) {
      if (delId && !db.deletedUserIds.includes(delId)) {
        db.deletedUserIds.unshift(delId);
      }
    }
    db.deletedUserIds = db.deletedUserIds.slice(0, 500);

    addAdminLog('Suppression Définitive Profil', removedLabel);
    saveDatabase();
    res.json({
      ok: true,
      deletedId: targetId,
      deletedUserIds: db.deletedUserIds,
      securityAlerts: computeSecurityAlerts(),
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.delete('/api/admin/conversations/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.conversations.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Conversation introuvable.' });
      return;
    }
    const [removed] = db.conversations.splice(idx, 1);
    addAdminLog('Suppression Conversation Administrateur', `${removed.clientName} ↔ ${removed.partnerName}`);
    saveDatabase();
    res.json({
      ok: true,
      conversations: db.conversations,
      securityAlerts: computeSecurityAlerts(),
      logs: db.adminLogs,
    });
  });

  app.post('/api/admin/espace', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.espacePosts)) db.espacePosts = [];
    const typeRaw = sanitizeText(req.body?.type, 20).toUpperCase();
    const type: EspacePost['type'] =
      typeRaw === 'VENTE' || typeRaw === 'TRAVAIL' || typeRaw === 'DEMANDE'
        ? (typeRaw as EspacePost['type'])
        : 'TRAVAIL';
    const title = sanitizeText(req.body?.title, 140);
    const description = sanitizeText(req.body?.description, 800);
    if (title.length < 3 || description.length < 5) {
      res.status(400).json({ error: 'Titre (min 3 caractères) et description (min 5 caractères) requis.' });
      return;
    }
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const priceCdf = Number(req.body?.priceCdf) > 0 ? Math.round(Number(req.body.priceCdf)) : null;
    const photoDataUrl =
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) || isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const videoUrl = isSafeRemoteMediaUrl(req.body?.videoUrl);
    const post: EspacePost = {
      id: `esp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      type,
      authorUserId: 'usr-admin-owner',
      authorName: 'Administrateur NAYOpro',
      authorRole: 'ADMIN',
      authorMatricule: 'ADMIN-NAYO',
      authorPhone: ADMIN_SUPPORT_PHONE,
      province,
      commune,
      title,
      description,
      priceCdf,
      photoDataUrl,
      videoUrl,
      pinned: typeof req.body?.pinned === 'boolean' ? req.body.pinned : true,
      likes: [],
      comments: [],
      createdAt: new Date().toISOString(),
    };
    db.espacePosts.unshift(post);
    addAdminLog('Création Publication Espace NAYO', post.title);
    saveDatabase();
    res.status(201).json({ post, espacePosts: db.espacePosts, logs: db.adminLogs });
  });

  app.patch('/api/admin/espace/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.espacePosts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Publication Espace NAYO introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toLowerCase();
    const post = db.espacePosts[idx];
    if (action === 'delete') {
      db.espacePosts.splice(idx, 1);
      addAdminLog('Suppression Publication Espace NAYO', post.title);
    } else if (action === 'pin') {
      post.pinned = true;
      addAdminLog('Épinglage Publication Espace NAYO', post.title);
    } else if (action === 'unpin') {
      post.pinned = false;
      addAdminLog('Désépinglage Publication Espace NAYO', post.title);
    } else if (action === 'hide') {
      post.hidden = true;
      addAdminLog('Masquage Publication Espace NAYO', post.title);
    } else if (action === 'show') {
      post.hidden = false;
      addAdminLog('Affichage Publication Espace NAYO', post.title);
    } else if (action === 'edit') {
      if (typeof req.body?.title === 'string' && sanitizeText(req.body.title, 140)) {
        post.title = sanitizeText(req.body.title, 140);
      }
      if (typeof req.body?.description === 'string' && sanitizeText(req.body.description, 800)) {
        post.description = sanitizeText(req.body.description, 800);
      }
      if (typeof req.body?.type === 'string') {
        const tRaw = sanitizeText(req.body.type, 20).toUpperCase();
        if (tRaw === 'DEMANDE' || tRaw === 'VENTE' || tRaw === 'TRAVAIL') {
          post.type = tRaw as EspacePostType;
        }
      }
      if (typeof req.body?.province === 'string' && sanitizeText(req.body.province, 60)) {
        post.province = sanitizeText(req.body.province, 60);
      }
      if (typeof req.body?.commune === 'string' && sanitizeText(req.body.commune, 60)) {
        post.commune = sanitizeText(req.body.commune, 60);
      }
      if (req.body?.priceCdf === null) post.priceCdf = null;
      else if (Number(req.body?.priceCdf) > 0) post.priceCdf = Math.round(Number(req.body.priceCdf));
      if (req.body?.photoDataUrl === '') post.photoDataUrl = undefined;
      else if (req.body?.photoDataUrl) {
        const safeP =
          isSafeRemoteMediaUrl(req.body.photoDataUrl) || isSafeAttachmentDataUrl(req.body.photoDataUrl);
        if (safeP) post.photoDataUrl = safeP;
      }
      if (req.body?.videoUrl === '') post.videoUrl = undefined;
      else if (req.body?.videoUrl) {
        const safeV = isSafeRemoteMediaUrl(req.body.videoUrl);
        if (safeV) post.videoUrl = safeV;
      }
      addAdminLog('Modification Publication Espace NAYO', post.title);
    } else {
      res.status(400).json({ error: 'Action modération invalide.' });
      return;
    }
    saveDatabase();
    res.json({ ok: true, espacePosts: db.espacePosts, logs: db.adminLogs });
  });

  app.patch('/api/admin/sos/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const alert = (db.sosAlerts || []).find((s) => s.id === req.params.id);
    if (!alert) {
      res.status(404).json({ error: 'Alerte SOS introuvable.' });
      return;
    }
    const statusRaw = sanitizeText(req.body?.status, 20).toUpperCase();
    alert.status = statusRaw === 'EN COURS' ? 'EN COURS' : statusRaw === 'OUVERT' ? 'OUVERT' : 'RÉSOLU';
    addAdminLog(`Statut SOS (${alert.status})`, `${alert.sosNumber} — ${alert.userName}`);
    saveDatabase();
    res.json({ alert, sosAlerts: db.sosAlerts, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/demands/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = (db.waitingDemands || []).findIndex((d) => d.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Demande en attente introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 30);
    if (action === 'delete') {
      const [removed] = db.waitingDemands.splice(idx, 1);
      addAdminLog('Suppression Demande en Attente', removed.query);
    } else {
      const d = db.waitingDemands[idx];
      d.status = action === 'Prise en charge' ? 'Prise en charge' : action === 'En attente' ? 'En attente' : 'Résolue';
      addAdminLog(`Demande (${d.status})`, d.query);
    }
    saveDatabase();
    res.json({ waitingDemands: db.waitingDemands, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.patch('/api/admin/contact-messages/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.contactMessages)) db.contactMessages = [];
    const idx = db.contactMessages.findIndex((c) => c.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Message contact introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 20).toUpperCase();
    if (action === 'DELETE') {
      const [removed] = db.contactMessages.splice(idx, 1);
      addAdminLog('Suppression Message Contact', removed.messageNumber);
    } else {
      const msg = db.contactMessages[idx];
      msg.status = action === 'LU' ? 'LU' : action === 'NOUVEAU' ? 'NOUVEAU' : 'TRAITÉ';
      addAdminLog(`Message Contact (${msg.status})`, `${msg.messageNumber} — ${msg.name}`);
    }
    saveDatabase();
    res.json({ contactMessages: db.contactMessages, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/notifications/mark-read', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    if (!Array.isArray(db.adminNotifications)) db.adminNotifications = [];
    const targetId = sanitizeText(req.body?.id, 100);
    if (targetId) {
      const item = db.adminNotifications.find((n) => n.id === targetId);
      if (item) item.read = true;
    } else {
      for (const n of db.adminNotifications) {
        n.read = true;
      }
    }
    saveDatabase();
    res.json({
      adminNotifications: db.adminNotifications,
      stats: computePlatformStats(),
    });
  });

  app.post('/api/admin/inactivity-cleanup', requireAuth, requireRole('ADMIN'), (req, res) => {
    const confirmPhrase = String(req.body?.confirmPhrase || '').trim().toUpperCase();
    if (req.body?.confirmCleanup !== true || confirmPhrase !== 'NETTOYER') {
      res.status(400).json({
        error:
          'Confirmation explicite du Boss requise (confirmCleanup: true et mot-clé NETTOYER) avant tout nettoyage de comptes inactifs.',
      });
      return;
    }
    const preCleanupBackup = createPlatformBackup('AVANT_NETTOYAGE_INACTIVITE');
    if (!preCleanupBackup.verified || preCleanupBackup.status !== 'reussie') {
      res.status(409).json({
        error: 'Nettoyage annulé : la sauvegarde automatique préalable n’a pas pu être vérifiée.',
        preCleanupBackup,
      });
      return;
    }
    const raw = runInactivityCleanup();
    addAdminLog(
      'Nettoyage Automatique Inactivité',
      `${raw.warnedCount} averti(s) · ${raw.cleanedCount} nettoyé(s) · Sauvegarde préalable : ${preCleanupBackup.filename}`
    );
    saveDatabase();
    const db = getDb();
    res.json({
      result: { warned: raw.warnedCount, cleaned: raw.cleanedCount },
      preCleanupBackup: {
        id: preCleanupBackup.id,
        filename: preCleanupBackup.filename,
        verified: preCleanupBackup.verified,
        createdAt: preCleanupBackup.createdAt,
      },
      users: db.users.map(sanitizeUserForAdmin),
      traceabilityJournal: db.traceabilityJournal,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.get('/api/admin/traceability/export', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const format = sanitizeText(req.query.format, 10).toLowerCase();
    const journal = db.traceabilityJournal || [];
    const sosList = db.sosAlerts || [];
    const invoicesList = db.invoices || [];

    if (format === 'json') {
      res.setHeader('Content-Disposition', 'attachment; filename="NAYOpro-dossier-tracabilite.json"');
      res.json({
        generatedAt: new Date().toISOString(),
        platform: BRAND_INFO.name,
        website: BRAND_INFO.website,
        founderPhone: ADMIN_SUPPORT_PHONE,
        sosAlerts: sosList,
        invoices: invoicesList,
        traceabilityJournal: journal,
      });
      return;
    }

    const rowsHtml = journal
      .map(
        (entry) => `
        <tr>
          <td><strong>${escapeHtmlSafe(entry.traceNumber)}</strong></td>
          <td>${escapeHtmlSafe(entry.category)}</td>
          <td>${escapeHtmlSafe(entry.createdAt)}</td>
          <td>${escapeHtmlSafe(entry.actorName)} (${escapeHtmlSafe(entry.actorMatricule || '-')}) · ${escapeHtmlSafe(entry.actorPhone || '-')}</td>
          <td>${escapeHtmlSafe(entry.targetName || '-')} (${escapeHtmlSafe(entry.targetMatricule || '-')})</td>
          <td>${escapeHtmlSafe([entry.province, entry.commune, entry.quartier ? `Q/${entry.quartier}` : '', entry.avenue ? `Av. ${entry.avenue}` : '', entry.parcelNumber ? `N°${entry.parcelNumber}` : ''].filter(Boolean).join(', '))}</td>
          <td>${entry.gpsLat != null && entry.gpsLng != null ? `${entry.gpsLat}, ${entry.gpsLng}` : '-'}</td>
          <td>${escapeHtmlSafe(entry.summary)}</td>
        </tr>`
      )
      .join('\n');

    const html = `<!doctype html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Dossier Officiel Traçabilité & Sécurité NAYOpro — Police / Justice</title>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; margin: 24px; font-size: 12px; }
    h1 { color: #071A3E; margin-bottom: 4px; }
    .meta { color: #475569; margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
    th { background: #071A3E; color: #fff; }
  </style>
</head>
<body>
  <h1>NAYOpro — Dossier Officiel de Traçabilité &amp; Sécurité (Police / Justice)</h1>
  <div class="meta">Site : ${escapeHtmlSafe(BRAND_INFO.website)} · Généré le ${escapeHtmlSafe(new Date().toLocaleString('fr-FR'))} · Alertes SOS : ${sosList.length} · Factures officielles : ${invoicesList.length} · Entrées : ${journal.length}</div>
  <table>
    <thead>
      <tr>
        <th>Réf.</th>
        <th>Catégorie</th>
        <th>Date / Heure</th>
        <th>Acteur / Matricule / Tél</th>
        <th>Cible</th>
        <th>Adresse complète enregistrée</th>
        <th>GPS</th>
        <th>Détails</th>
      </tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="NAYOpro-dossier-police-justice.html"');
    res.send(html);
  });

  app.get('/api/admin/data/export', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const {
      adminCredentialHash: _h,
      adminPinHash: _p,
      adminIpSecurity: _ipSec,
      ...restorableData
    } = db;
    res.json({
      exportedAt: new Date().toISOString(),
      version: 'NAYOpro-backup-v1',
      counts: {
        users: db.users.length,
        providers: db.providers.length,
        partners: db.partners.length,
        billboardAds: db.billboardAds.length,
        materials: db.materials.length,
        quotes: db.quotes.length,
        invoices: db.invoices.length,
        payments: db.payments.length,
        problemRequests: db.problemRequests.length,
        waitingDemands: db.waitingDemands.length,
        conversations: db.conversations.length,
      },
      data: restorableData,
    });
  });

  app.post('/api/admin/data/import', requireAuth, requireRole('ADMIN'), (req, res) => {
    const confirmPhrase = String(req.body?.confirmPhrase || '').trim().toUpperCase();
    if (req.body?.confirmImport !== true || confirmPhrase !== 'CONFIRMER') {
      res.status(400).json({
        error:
          'Confirmation explicite du Boss requise (confirmImport: true et mot-clé CONFIRMER) avant restauration globale.',
      });
      return;
    }
    const rawBackup = req.body?.backup;
    const candidate = (rawBackup && typeof rawBackup === 'object' && 'data' in rawBackup
      ? (rawBackup as { data: unknown }).data
      : rawBackup) as Partial<DatabaseState> | undefined;

    if (!candidate || typeof candidate !== 'object' || (!Array.isArray(candidate.users) && !Array.isArray(candidate.providers))) {
      res.status(400).json({ error: 'Fichier de sauvegarde NAYOpro invalide.' });
      return;
    }

    const preImportBackup = createPlatformBackup('AVANT_IMPORT_ADMIN');
    if (!preImportBackup.verified || preImportBackup.status !== 'reussie') {
      res.status(409).json({
        error: 'Importation annulée : la sauvegarde automatique de sécurité préalable a échoué.',
        preImportBackup,
      });
      return;
    }

    const restored = restoreDatabaseFromBackup(candidate);
    addAdminLog(
      'Importation Sauvegarde Données',
      `${restored.users.length} membres, ${restored.providers.length} experts/vendeurs, ${restored.billboardAds.length} campagnes · Sauvegarde préalable : ${preImportBackup.filename}`
    );
    saveDatabase(restored);
    res.json({
      ok: true,
      preImportBackup: {
        id: preImportBackup.id,
        filename: preImportBackup.filename,
        verified: preImportBackup.verified,
        createdAt: preImportBackup.createdAt,
      },
      counts: {
        users: restored.users.length,
        providers: restored.providers.length,
        partners: restored.partners.length,
        billboardAds: restored.billboardAds.length,
        materials: restored.materials.length,
        quotes: restored.quotes.length,
        invoices: restored.invoices.length,
        payments: restored.payments.length,
      },
      stats: computePlatformStats(),
    });
  });

  // RÈGLE 11 : Sauvegarde des données sans perte (Admin uniquement, sans mot de passe ni secret)
  app.get('/api/admin/data/safe-backup/summary', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json(computeSafeBackupSummary(db as unknown as Record<string, unknown>));
  });

  app.get('/api/admin/data/safe-backup/export', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const summary = computeSafeBackupSummary(db as unknown as Record<string, unknown>);
    const cleanData = stripSecretsDeep(db as unknown as Record<string, unknown>);
    const now = new Date();
    const stamp = now.toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
    res.json({
      exportedAt: now.toISOString(),
      version: 'NAYOpro-safe-backup-v2',
      filename: `NAYOPRO-sauvegarde-${stamp}.json`,
      secretsStripped: true,
      counts: summary.counts,
      breakdown: summary.breakdown,
      data: cleanData,
    });
  });

  app.post('/api/admin/data/safe-backup/restore', requireAuth, requireRole('ADMIN'), (req, res) => {
    if (req.body?.confirmRestore !== true) {
      res.status(400).json({ error: 'Confirmation administrateur obligatoire avant restauration prudente.' });
      return;
    }
    const rawBackup = req.body?.backup;
    const candidate = (
      rawBackup && typeof rawBackup === 'object' && 'data' in rawBackup
        ? (rawBackup as { data: unknown }).data
        : rawBackup
    ) as Partial<DatabaseState> | undefined;

    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      res.status(400).json({ error: 'Fichier de sauvegarde NAYOpro invalide.' });
      return;
    }
    const hasCollection =
      Array.isArray(candidate.users) ||
      Array.isArray(candidate.providers) ||
      Array.isArray(candidate.payments) ||
      Array.isArray(candidate.espacePosts) ||
      Array.isArray(candidate.billboardAds) ||
      Boolean(candidate.subscriptionConfig && typeof candidate.subscriptionConfig === 'object');

    if (!hasCollection) {
      res.status(400).json({ error: 'Aucune collection NAYOpro reconnue dans ce fichier.' });
      return;
    }

    const preRestoreBackup = createPlatformBackup('PRE_RESTORE');
    if (!preRestoreBackup.verified || preRestoreBackup.status !== 'reussie') {
      res.status(409).json({
        error: 'Restauration prudente annulée : la sauvegarde automatique de sécurité préalable a échoué.',
        preRestoreBackup,
      });
      return;
    }

    const { verification } = safeMergeDatabaseFromBackup(candidate);
    if (!verification.verified) {
      res.status(409).json({
        error: 'Restauration annulée automatiquement : la vérification des anciens comptes ou paiements a échoué.',
        verification,
      });
      return;
    }

    addAdminLog(
      'Restauration prudente (Règle 11)',
      `Avant: ${verification.before.inscriptions} inscr. / ${verification.before.paiements} paiem. → Après: ${verification.after.inscriptions} inscr. / ${verification.after.paiements} paiem. (${verification.addedRecords} ajouté(s), ${verification.keptNewerRecords} conservé(s) intact(s)) · Sauvegarde préalable : ${preRestoreBackup.filename}`
    );
    saveDatabase();

    res.json({
      ok: true,
      preRestoreBackup: {
        id: preRestoreBackup.id,
        filename: preRestoreBackup.filename,
        verified: preRestoreBackup.verified,
        createdAt: preRestoreBackup.createdAt,
      },
      verification,
      stats: computePlatformStats(),
    });
  });

  // POINT C — Outil Admin de fusion sécurisée (CL-0003 + EX-0022 + EX-0023)
  // CONDITION 1 : aperçu réel obligatoire, arrêt strict si une fiche manque, sauvegarde JSON,
  // archivage réversible (0 suppression), et exécution idempotente.
  const normalizeMatQuery = (raw: string) =>
    String(raw || '').trim().toUpperCase().replace(/^NAYO-/, '');

  const findRecordsByMatricule = (db: DatabaseState, rawMat: string) => {
    const clean = String(rawMat || '').trim().toUpperCase();
    const shortKey = normalizeMatQuery(clean);
    const matchMat = (m?: string | null) => {
      if (!m) return false;
      const mu = m.trim().toUpperCase();
      return mu === clean || normalizeMatQuery(mu) === shortKey;
    };
    const matchedUsers = (db.users || []).filter(
      (u) => matchMat(u.matricule) || (Array.isArray(u.secondaryMatricules) && u.secondaryMatricules.some(matchMat))
    );
    const matchedProviders = (db.providers || []).filter((p) => matchMat(p.matricule));
    return { matchedUsers, matchedProviders };
  };

  const countLinkedRecords = (db: DatabaseState, userIds: string[], providerIds: string[]) => {
    const uSet = new Set(userIds.filter(Boolean));
    const pSet = new Set(providerIds.filter(Boolean));
    return {
      payments: (db.payments || []).filter((x) => uSet.has(x.userId || '') || uSet.has(x.accountUserId || '') || pSet.has(x.providerId || '') || pSet.has(x.expertId || '')).length,
      paiementsRecus: (db.paiementsRecus || []).filter((x) => pSet.has(x.expertId || '')).length,
      reclamations: (db.reclamations || []).filter((x) => pSet.has(x.providerId || '')).length,
      quotes: (db.quotes || []).filter((x) => pSet.has(x.providerId || '') || uSet.has(x.clientId || '')).length,
      reviews: (db.reviews || []).filter((x) => pSet.has(x.providerId || '')).length,
      messages: (db.conversations || []).filter((c) => pSet.has(c.partnerProviderId || '') || uSet.has(c.clientUserId || '') || uSet.has(c.partnerUserId || '')).reduce((acc, c) => acc + (Array.isArray(c.messages) ? c.messages.length : 1), 0),
      materials: (db.materials || []).filter((m) => pSet.has(m.sellerId || '')).length,
      billboardAds: (db.billboardAds || []).filter((a) => pSet.has(a.providerId || '')).length,
      identityVerifications: (db.identityVerifications || []).filter((v) => uSet.has(v.userId || '') || pSet.has(v.providerId || '')).length,
    };
  };

  const resolveMergePreviewPayload = (db: DatabaseState, rawMatricules: string[]) => {
    const mats = rawMatricules
      .map((m) => String(m || '').trim().toUpperCase())
      .filter(Boolean);
    const entries = mats.map((mat) => {
      const { matchedUsers, matchedProviders } = findRecordsByMatricule(db, mat);
      const primaryUser = matchedUsers[0] || null;
      const primaryProvider = matchedProviders[0] || null;
      const uIds = matchedUsers.map((u) => u.id);
      const pIds = matchedProviders.map((p) => p.id);
      const counts = countLinkedRecords(db, uIds, pIds);
      const found = Boolean(primaryUser || primaryProvider);
      return {
        requestedMatricule: mat,
        found,
        user: primaryUser ? sanitizeUserForAdmin(primaryUser) : null,
        provider: primaryProvider || null,
        allUserIds: uIds,
        allProviderIds: pIds,
        linkedCounts: counts,
        isArchived: Boolean(primaryProvider?.archived || primaryProvider?.mergedInto || primaryUser?.archived || primaryUser?.mergedInto),
        mergedInto: primaryProvider?.mergedInto || primaryUser?.mergedInto || null,
      };
    });

    const missingMatricules = entries.filter((e) => !e.found).map((e) => e.requestedMatricule);
    const userMap = new Map<string, StoredUser>();
    const provMap = new Map<string, ExpertProfile>();
    for (const e of entries) {
      if (e.user) {
        const foundU = db.users.find((u) => u.id === e.user!.id);
        if (foundU) userMap.set(foundU.id, foundU);
      }
      if (e.provider) {
        const foundP = db.providers.find((p) => p.id === e.provider!.id);
        if (foundP) provMap.set(foundP.id, foundP);
      }
    }
    const allUsers = Array.from(userMap.values());
    const allProviders = Array.from(provMap.values());

    // Choisir le compte maître (CL si présent) et le provider maître (EX le plus ancien / non archivé)
    const masterUser =
      allUsers.find((u) => normalizeMatQuery(u.matricule || '').startsWith('CL-')) ||
      allUsers[0] ||
      null;
    const masterProvider =
      allProviders.find((p) => normalizeMatQuery(p.matricule || '') === 'EX-0022') ||
      allProviders.find((p) => !p.archived && !p.mergedInto) ||
      allProviders[0] ||
      null;

    // Condition 3 : Meilleur abonnement ACTIF avec date de fin la plus tardive
    const nowMs = Date.now();
    const parseEnd = (iso?: string | null) => {
      if (!iso) return 0;
      const ms = Date.parse(iso);
      return Number.isFinite(ms) ? ms : 0;
    };
    const subCandidates = [
      ...allProviders.map((p) => ({ status: p.subscriptionStatus, startAt: p.subscriptionStartAt || null, endAt: p.subscriptionEndAt || null, category: p.subscriptionCategory })),
      ...allUsers.map((u) => ({ status: u.subscriptionStatus, startAt: u.subscriptionStartAt || null, endAt: u.subscriptionEndAt || null, category: u.subscriptionCategory })),
    ];
    const activeFuture = subCandidates
      .filter((c) => c.status === 'ACTIF' && (parseEnd(c.endAt) === 0 || parseEnd(c.endAt) > nowMs))
      .sort((a, b) => parseEnd(b.endAt) - parseEnd(a.endAt));
    const chosenSub =
      activeFuture[0] ||
      subCandidates.sort((a, b) => parseEnd(b.endAt) - parseEnd(a.endAt))[0] ||
      null;

    const bestPhone =
      allUsers.find((u) => u.phone && normalizePhoneDigits(u.phone).length >= 9)?.phone ||
      allProviders.find((p) => p.phone && normalizePhoneDigits(p.phone).length >= 9)?.phone ||
      '';
    const bestEmail =
      allUsers.find((u) => u.email && u.email.trim().includes('@'))?.email ||
      allProviders.find((p) => p.email && p.email.trim().includes('@'))?.email ||
      '';

    const secondaryProviders = masterProvider ? allProviders.filter((p) => p.id !== masterProvider.id) : [];
    const alreadyMerged =
      missingMatricules.length === 0 &&
      secondaryProviders.length > 0 &&
      secondaryProviders.every((p) => p.archived && p.mergedInto === masterProvider?.id);

    const backupSnapshot = {
      exportedAt: new Date().toISOString(),
      matricules: mats,
      users: allUsers.map((u) => sanitizeUserForAdmin(u)),
      providers: allProviders,
      linkedCounts: countLinkedRecords(
        db,
        allUsers.map((u) => u.id),
        allProviders.map((p) => p.id)
      ),
    };

    return {
      ok: missingMatricules.length === 0,
      alreadyMerged,
      error:
        missingMatricules.length > 0
          ? `Fusion bloquée : fiche(s) introuvable(s) dans la base de production : ${missingMatricules.join(', ')}. Aucune modification effectuée.`
          : null,
      matricules: mats,
      missingMatricules,
      entries,
      proposedMaster: {
        masterUserId: masterUser?.id || null,
        masterUserMatricule: masterUser?.matricule || null,
        masterProviderId: masterProvider?.id || null,
        masterProviderMatricule: masterProvider?.matricule || null,
        archivedProviderMatricules: secondaryProviders.map((p) => p.matricule || p.id),
        phone: bestPhone,
        email: bestEmail,
        subscriptionStatus: chosenSub?.status || 'INACTIF',
        subscriptionStartAt: chosenSub?.startAt || null,
        subscriptionEndAt: chosenSub?.endAt || null,
        roles: ['CLIENT', 'EXPERT'],
      },
      backupSnapshot,
      archives: (db.mergeArchives || []).slice(0, 10),
    };
  };

  app.post('/api/admin/members/merge-preview', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rawMats = Array.isArray(req.body?.matricules) && req.body.matricules.length > 0
      ? req.body.matricules
      : ['NAYO-CL-0003', 'NAYO-EX-0022', 'NAYO-EX-0023'];
    const payload = resolveMergePreviewPayload(db, rawMats);
    res.json(payload);
  });

  app.get('/api/admin/members/merge-archives', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({
      archives: (db.mergeArchives || []).map((a) => ({
        id: a.id,
        createdAt: a.createdAt,
        createdBy: a.createdBy,
        matricules: a.matricules,
        masterUserId: a.masterUserId,
        masterProviderId: a.masterProviderId,
        archivedProviderIds: a.archivedProviderIds,
        restoredAt: a.restoredAt || null,
        linkedCounts: a.snapshot?.linkedCounts || {},
      })),
    });
  });

  app.post('/api/admin/members/merge-execute', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    if (req.body?.confirm !== true) {
      res.status(400).json({ error: 'Confirmation explicite requise (confirm: true).' });
      return;
    }
    const rawMats = Array.isArray(req.body?.matricules) && req.body.matricules.length > 0
      ? req.body.matricules
      : ['NAYO-CL-0003', 'NAYO-EX-0022', 'NAYO-EX-0023'];
    const preview = resolveMergePreviewPayload(db, rawMats);
    if (!preview.ok) {
      res.status(400).json({ ok: false, error: preview.error, missingMatricules: preview.missingMatricules, preview });
      return;
    }
    if (preview.alreadyMerged) {
      res.json({
        ok: true,
        alreadyMerged: true,
        message: 'Ces fiches sont déjà fusionnées (opération idempotente — aucune modification ni duplication).',
        preview,
      });
      return;
    }
    const masterUserId = preview.proposedMaster.masterUserId;
    const masterProviderId = preview.proposedMaster.masterProviderId;
    const masterUser = db.users.find((u) => u.id === masterUserId);
    const masterProvider = db.providers.find((p) => p.id === masterProviderId);
    if (!masterUser || !masterProvider) {
      res.status(400).json({ ok: false, error: 'Impossible de déterminer les fiches maîtres (CL + EX).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const allUserIds = Array.from(new Set(preview.entries.flatMap((e) => e.allUserIds)));
    const allProviderIds = Array.from(new Set(preview.entries.flatMap((e) => e.allProviderIds)));
    const secondaryUserIds = allUserIds.filter((id) => id !== masterUser.id);
    const secondaryProviderIds = allProviderIds.filter((id) => id !== masterProvider.id);

    // Sauvegarde intégrale avant toute modification
    if (!Array.isArray(db.mergeArchives)) db.mergeArchives = [];
    const archiveId = `merge-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const archiveEntry = {
      id: archiveId,
      createdAt: nowIso,
      createdBy: req.authUser?.id || 'ADMIN',
      matricules: preview.matricules,
      masterUserId: masterUser.id,
      masterProviderId: masterProvider.id,
      archivedProviderIds: secondaryProviderIds,
      snapshot: {
        users: structuredClone(db.users.filter((u) => allUserIds.includes(u.id))),
        providers: structuredClone(db.providers.filter((p) => allProviderIds.includes(p.id))),
        linkedCounts: preview.backupSnapshot.linkedCounts,
      },
    };
    db.mergeArchives.unshift(archiveEntry);

    const sharedPersonId = masterUser.linkedPersonId || masterProvider.linkedPersonId || `person-${masterUser.id}`;
    const bestPhone = preview.proposedMaster.phone || masterUser.phone || masterProvider.phone || '';
    const bestEmail = preview.proposedMaster.email || masterUser.email || masterProvider.email || '';
    const bestStatus = preview.proposedMaster.subscriptionStatus;
    const bestStartAt = preview.proposedMaster.subscriptionStartAt;
    const bestEndAt = preview.proposedMaster.subscriptionEndAt;

    const secondaryMats = Array.from(
      new Set([
        ...(Array.isArray(masterUser.secondaryMatricules) ? masterUser.secondaryMatricules : []),
        ...db.users.filter((u) => secondaryUserIds.includes(u.id)).map((u) => u.matricule || '').filter(Boolean),
        ...db.providers.filter((p) => secondaryProviderIds.includes(p.id)).map((p) => p.matricule || '').filter(Boolean),
        ...(masterProvider.matricule && masterProvider.matricule !== masterUser.matricule ? [masterProvider.matricule] : []),
      ])
    );

    // Mise à jour non destructive des fiches maîtres (CL + EX liés en 1 seule personne)
    masterUser.linkedPersonId = sharedPersonId;
    masterUser.providerId = masterProvider.id;
    masterUser.roles = Array.from(new Set(['CLIENT', 'EXPERT', ...(Array.isArray(masterUser.roles) ? masterUser.roles : [])]));
    masterUser.secondaryMatricules = secondaryMats;
    if (bestPhone) masterUser.phone = bestPhone;
    if (bestEmail) masterUser.email = bestEmail;
    masterUser.subscriptionStatus = bestStatus;
    masterUser.subscriptionStartAt = bestStartAt;
    masterUser.subscriptionEndAt = bestEndAt;
    masterUser.mergedFrom = Array.from(new Set([...(masterUser.mergedFrom || []), ...secondaryProviderIds, ...secondaryUserIds]));

    masterProvider.userId = masterUser.id;
    masterProvider.linkedPersonId = sharedPersonId;
    if (bestPhone) {
      masterProvider.phone = bestPhone;
      masterProvider.whatsapp = bestPhone;
    }
    if (bestEmail) masterProvider.email = bestEmail;
    masterProvider.subscriptionStatus = bestStatus;
    masterProvider.subscriptionStartAt = bestStartAt;
    masterProvider.subscriptionEndAt = bestEndAt;
    masterProvider.mergedFrom = Array.from(
      new Set([
        ...(masterProvider.mergedFrom || []),
        ...db.providers.filter((p) => secondaryProviderIds.includes(p.id)).map((p) => p.matricule || p.id),
      ])
    );
    masterProvider.secondaryMatricules = secondaryMats;

    // Archivage réversible (0 suppression définitive)
    for (const secP of db.providers) {
      if (secondaryProviderIds.includes(secP.id)) {
        secP.archived = true;
        secP.hidden = true;
        secP.mergedInto = masterProvider.id;
        secP.archivedAt = nowIso;
        secP.linkedPersonId = sharedPersonId;
      }
    }
    for (const secU of db.users) {
      if (secondaryUserIds.includes(secU.id)) {
        secU.archived = true;
        secU.mergedInto = masterUser.id;
        secU.archivedAt = nowIso;
        secU.linkedPersonId = sharedPersonId;
      }
    }

    // Rattachement de tout l'historique vers masterUser / masterProvider
    const secUSet = new Set(secondaryUserIds);
    const secPSet = new Set(secondaryProviderIds);
    let relinkedCount = 0;
    for (const pay of db.payments || []) {
      if (secPSet.has(pay.providerId) || secPSet.has(pay.expertId || '') || secUSet.has(pay.userId || '') || secUSet.has(pay.accountUserId || '')) {
        pay.providerId = masterProvider.id;
        pay.expertId = masterProvider.id;
        pay.userId = masterUser.id;
        pay.accountUserId = masterUser.id;
        relinkedCount += 1;
      }
    }
    for (const pr of db.paiementsRecus || []) {
      if (secPSet.has(pr.expertId || '')) {
        pr.expertId = masterProvider.id;
        relinkedCount += 1;
      }
    }
    for (const rec of db.reclamations || []) {
      if (secPSet.has(rec.providerId || '')) {
        rec.providerId = masterProvider.id;
        relinkedCount += 1;
      }
    }
    for (const q of db.quotes || []) {
      if (secPSet.has(q.providerId)) { q.providerId = masterProvider.id; relinkedCount += 1; }
      if (secUSet.has(q.clientId || '')) { q.clientId = masterUser.id; relinkedCount += 1; }
    }
    for (const r of db.reviews || []) {
      if (secPSet.has(r.providerId)) { r.providerId = masterProvider.id; relinkedCount += 1; }
    }
    for (const c of db.conversations || []) {
      if (secPSet.has(c.partnerProviderId || '')) { c.partnerProviderId = masterProvider.id; relinkedCount += 1; }
      if (secUSet.has(c.clientUserId || '')) { c.clientUserId = masterUser.id; relinkedCount += 1; }
      if (secUSet.has(c.partnerUserId || '')) { c.partnerUserId = masterUser.id; relinkedCount += 1; }
    }
    for (const m of db.materials || []) {
      if (secPSet.has(m.sellerId || '')) { m.sellerId = masterProvider.id; relinkedCount += 1; }
    }
    for (const ad of db.billboardAds || []) {
      if (secPSet.has(ad.providerId || '')) { ad.providerId = masterProvider.id; relinkedCount += 1; }
    }
    for (const idv of db.identityVerifications || []) {
      if (secPSet.has(idv.providerId || '')) { idv.providerId = masterProvider.id; relinkedCount += 1; }
      if (secUSet.has(idv.userId || '')) { idv.userId = masterUser.id; relinkedCount += 1; }
    }

    addAdminLog(
      'Fusion non destructive (CL/EX)',
      `Maître : ${masterUser.matricule || masterUser.id} + ${masterProvider.matricule || masterProvider.id} · Archivé(s) : ${secondaryProviderIds.join(', ') || 'aucun'} · ${relinkedCount} enregistrement(s) rattaché(s) · Archive ${archiveId}`
    );
    saveDatabase();
    triggerAutomaticBackup('AUTO_HISTORIQUE');

    res.json({
      ok: true,
      alreadyMerged: false,
      archiveId,
      relinkedCount,
      masterUser: sanitizeUserForAdmin(masterUser),
      masterProvider,
      archivedProviderIds: secondaryProviderIds,
      archivedUserIds: secondaryUserIds,
      backupSnapshot: preview.backupSnapshot,
      preview: resolveMergePreviewPayload(db, rawMats),
    });
  });

  app.post('/api/admin/members/merge-restore', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const archiveId = sanitizeText(req.body?.archiveId, 128);
    const archive = (db.mergeArchives || []).find((a) => a.id === archiveId);
    if (!archive) {
      res.status(404).json({ error: 'Archive de fusion introuvable.' });
      return;
    }
    const snapUsers = archive.snapshot?.users || [];
    const snapProvs = archive.snapshot?.providers || [];
    for (const oldU of snapUsers) {
      const idx = db.users.findIndex((u) => u.id === oldU.id);
      if (idx >= 0) db.users[idx] = structuredClone(oldU);
      else db.users.push(structuredClone(oldU));
    }
    for (const oldP of snapProvs) {
      const idx = db.providers.findIndex((p) => p.id === oldP.id);
      if (idx >= 0) db.providers[idx] = structuredClone(oldP);
      else db.providers.push(structuredClone(oldP));
    }
    archive.restoredAt = new Date().toISOString();
    addAdminLog('Restauration archive de fusion', `Archive ${archiveId} restaurée (${archive.matricules.join(', ')}).`);
    saveDatabase();
    res.json({ ok: true, archiveId, restoredAt: archive.restoredAt });
  });

  // DIAGNOSTIC EN LECTURE SEULE : cartographie réelle des sources serveur (aucune écriture, aucun secret)
  app.get('/api/admin/diagnostics/sources', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const dbPath = path.join(DATA_DIR, 'nayopro-db.json');
    let fileExists = false;
    let fileSizeBytes = 0;
    let fileMtimeIso: string | null = null;
    try {
      fileExists = fs.existsSync(dbPath);
      if (fileExists) {
        const st = fs.statSync(dbPath);
        fileSizeBytes = st.size;
        fileMtimeIso = st.mtime.toISOString();
      }
    } catch {
      // ignore stat error
    }
    const persistence = getDatabasePersistenceHealth();
    const users = Array.isArray(db.users) ? db.users : [];
    const providers = Array.isArray(db.providers) ? db.providers : [];
    const nonAdminActiveUsers = users.filter((u) => u.role !== 'ADMIN' && !u.inactiveCleanedAt && !u.archived && !u.mergedInto);
    const archivedUsers = users.filter((u) => u.archived || u.mergedInto);
    const archivedProviders = providers.filter((p) => p.archived || p.mergedInto);
    const providerByCat: Record<string, number> = {};
    for (const p of providers) {
      const cat = String(p.accountCategory || 'INCONNU').toUpperCase();
      providerByCat[cat] = (providerByCat[cat] || 0) + 1;
    }

    const targets = ['NAYO-CL-0003', 'NAYO-EX-0022', 'NAYO-EX-0023'];
    const targetChecks = targets.map((target) => {
      const shortKey = target.replace(/^NAYO-/, '');
      const uHit = users.find((u) => {
        const m = String(u.matricule || '').trim().toUpperCase();
        return m === target || m.replace(/^NAYO-/, '') === shortKey;
      });
      const pHit = providers.find((p) => {
        const m = String(p.matricule || '').trim().toUpperCase();
        return m === target || m.replace(/^NAYO-/, '') === shortKey;
      });
      return {
        matricule: target,
        inUsers: Boolean(uHit),
        userStatus: uHit?.subscriptionStatus || null,
        userEndAt: uHit?.subscriptionEndAt || null,
        inProviders: Boolean(pHit),
        providerStatus: pHit?.subscriptionStatus || null,
        providerEndAt: pHit?.subscriptionEndAt || null,
      };
    });

    const userMatriculesSample = users
      .map((u) => u.matricule || '')
      .filter(Boolean);
    const providerMatriculesSample = providers
      .map((p) => p.matricule || '')
      .filter(Boolean);

    res.json({
      checkedAt: new Date().toISOString(),
      environment: {
        dataDir: DATA_DIR,
        dbPath,
        dbFileExists: fileExists,
        dbFileSizeKb: Math.round(fileSizeBytes / 1024),
        dbFileMtimeIso: fileMtimeIso,
        kService: process.env.K_SERVICE?.trim() || 'local',
        kRevision: process.env.K_REVISION?.trim() || null,
        explicitDataDirEnv: Boolean(process.env.NAYOPRO_DATA_DIR?.trim()),
        isServerlessEnv: Boolean(process.env.VERCEL || process.env.NOW_REGION || process.env.AWS_LAMBDA_FUNCTION_NAME),
        persistenceHealthy: persistence.healthy,
        writeProtected: persistence.writeProtected,
        lastSavedAt: persistence.lastSavedAt || null,
        lastError: persistence.lastError || null,
      },
      counts: {
        usersTotal: users.length,
        usersNonAdminActive: nonAdminActiveUsers.length,
        usersArchived: archivedUsers.length,
        providersTotal: providers.length,
        providersArchived: archivedProviders.length,
        providersByCategory: providerByCat,
        payments: (db.payments || []).length,
        paiementsRecus: (db.paiementsRecus || []).length,
        reclamations: (db.reclamations || []).length,
        quotes: (db.quotes || []).length,
        reviews: (db.reviews || []).length,
        conversations: (db.conversations || []).length,
        materials: (db.materials || []).length,
        billboardAds: (db.billboardAds || []).length,
        blockedAttempts: (db.blockedAttempts || []).length,
        identityVerifications: (db.identityVerifications || []).length,
        mergeArchives: (db.mergeArchives || []).length,
      },
      targetChecks,
      samples: {
        firstUserMatricules: userMatriculesSample.slice(0, 5),
        lastUserMatricules: userMatriculesSample.slice(-5),
        firstProviderMatricules: providerMatriculesSample.slice(0, 5),
        lastProviderMatricules: providerMatriculesSample.slice(-5),
      },
    });
  });
}
