import type { Express, Request, Response } from 'express';
import { BOSS_UID, isBossEmail, isSamePhoneNumber } from '../shared/boss.ts';
import {
  computeRule33MonthlyReport,
  evaluateRule33CleanupCandidate,
  normalizeRule33Category,
  type Rule33AccountCategoryLabel,
  type Rule33ActivationOverview,
  type Rule33CleanupCandidate,
  type Rule33CleanupPreviewReport,
  type Rule33ExemptAdminAccount,
  type Rule33PendingAccountItem,
  type Rule33ProviderInput,
  type Rule33ReaderStatsInput,
  type Rule33UnpaidActiveAuditItem,
} from '../shared/rule33Merit.ts';
import { extractFirebaseIdTokenFromRequest } from './cielOuvertFirestore.ts';
import { appendR32AuditJournalEntry } from './r32SettingsFirestore.ts';
import {
  type AuthenticatedRequest,
  optionalAuth,
  requireAuth,
  requireRole,
  sanitizeText,
} from './serverContext.ts';
import { addAdminLog, getDb, recordAccountActivationLog, saveDatabase } from './store.ts';

type StoredDb = ReturnType<typeof getDb>;
type StoredUserRow = StoredDb['users'][number];
type StoredProviderRow = StoredDb['providers'][number];

function isBossOrAdminUser(user?: StoredUserRow | null): boolean {
  if (!user) return false;
  return Boolean(
    user.role === 'ADMIN' ||
      user.id === 'usr-admin-owner' ||
      user.id === BOSS_UID ||
      isBossEmail(user.email)
  );
}

function getBossAdminUsers(db: StoredDb): StoredUserRow[] {
  return (db.users || []).filter((u) => isBossOrAdminUser(u));
}

function isBossOrAdminProvider(
  provider: StoredProviderRow,
  usersById: Map<string, StoredUserRow>,
  bossUsers: StoredUserRow[]
): boolean {
  const owner = provider.userId ? usersById.get(provider.userId) : undefined;
  if (isBossOrAdminUser(owner)) return true;
  if (isBossEmail(provider.email)) return true;
  if (bossUsers.some((b) => b.providerId && b.providerId === provider.id)) return true;
  if (provider.phone && bossUsers.some((b) => b.phone && isSamePhoneNumber(b.phone, provider.phone))) {
    return true;
  }
  return false;
}

function collectExemptAdminAccounts(db: StoredDb): Rule33ExemptAdminAccount[] {
  const usersById = new Map((db.users || []).map((u) => [u.id, u]));
  const bossUsers = getBossAdminUsers(db);
  const seenIds = new Set<string>();
  const list: Rule33ExemptAdminAccount[] = [];

  for (const u of bossUsers) {
    if (seenIds.has(u.id)) continue;
    seenIds.add(u.id);
    list.push({
      id: u.id,
      name: u.name || 'Boss NAYOpro',
      email: u.email || '',
      role: u.role || 'ADMIN',
      source: 'USER_ADMIN',
    });
  }

  for (const p of db.providers || []) {
    if (!isBossOrAdminProvider(p, usersById, bossUsers)) continue;
    if (p.userId && seenIds.has(p.userId)) continue;
    if (seenIds.has(p.id)) continue;
    seenIds.add(p.id);
    list.push({
      id: p.id,
      name: p.name || 'Boss NAYOpro',
      email: p.email || '',
      role: 'ADMIN',
      source: 'PROVIDER_ADMIN',
    });
  }

  return list;
}

function buildRealValidatedPaymentSets(db: StoredDb): {
  validatedIds: Set<string>;
  pendingIds: Set<string>;
} {
  const validatedIds = new Set<string>();
  const pendingIds = new Set<string>();

  for (const pay of db.payments || []) {
    const status = String(pay.status || '').trim().toLowerCase();
    const statut = String(pay.statut || '').trim().toLowerCase();
    const isValid = status.includes('valid') || statut === 'valide';
    const isPending = status.includes('attente') || statut === 'en_attente';
    const keys = [pay.providerId, pay.expertId, pay.userId, pay.accountUserId]
      .map((v) => String(v || '').trim())
      .filter(Boolean);
    for (const k of keys) {
      if (isValid) validatedIds.add(k);
      if (isPending) pendingIds.add(k);
    }
  }

  for (const pr of db.paiementsRecus || []) {
    const keys = [pr.expertId].map((v) => String(v || '').trim()).filter(Boolean);
    for (const k of keys) {
      validatedIds.add(k);
    }
  }

  return { validatedIds, pendingIds };
}

function normalizeCategoryLabel(raw?: string | null): Rule33AccountCategoryLabel {
  const val = String(raw || '').trim().toUpperCase();
  if (val === 'CLIENT') return 'CLIENT';
  return normalizeRule33Category(val);
}

function buildRule33ActivationOverviewFromDb(): Rule33ActivationOverview {
  const db = getDb();
  const usersById = new Map((db.users || []).map((u) => [u.id, u]));
  const providersById = new Map((db.providers || []).map((p) => [p.id, p]));
  const bossUsers = getBossAdminUsers(db);
  const exemptAdminAccounts = collectExemptAdminAccounts(db);
  const { validatedIds, pendingIds } = buildRealValidatedPaymentSets(db);

  const pendingAccounts: Rule33PendingAccountItem[] = [];
  const activeWithoutRealPayment: Rule33UnpaidActiveAuditItem[] = [];
  let activeWithRealPaymentCount = 0;

  const seenProviderIds = new Set<string>();
  for (const p of db.providers || []) {
    seenProviderIds.add(p.id);
    if (isBossOrAdminProvider(p, usersById, bossUsers)) continue;
    const owner = p.userId ? usersById.get(p.userId) : undefined;
    const st = String(p.subscriptionStatus || 'EN ATTENTE').trim().toUpperCase();
    const cat = normalizeCategoryLabel(p.accountCategory || p.accountType);
    const hasRealPayment =
      validatedIds.has(p.id) || (Boolean(p.userId) && validatedIds.has(String(p.userId)));
    const hasPendingPayment =
      pendingIds.has(p.id) || (Boolean(p.userId) && pendingIds.has(String(p.userId)));

    if (st === 'EN ATTENTE' || st === 'EXPIRÉ' || st === 'INACTIF') {
      pendingAccounts.push({
        id: p.id,
        userId: owner?.id || p.userId || undefined,
        providerId: p.id,
        name: p.name || owner?.name || 'Prestataire',
        category: cat,
        phone: p.phone || owner?.phone || '',
        email: p.email || owner?.email || '',
        province: p.province || owner?.province || '',
        commune: p.commune || owner?.commune || '',
        matricule: p.matricule || owner?.matricule || '',
        createdAt: p.createdAt || owner?.createdAt || '',
        subscriptionStatus: st,
        hasPendingPayment,
        rejectionReason: p.activationRejectedReason || p.subscriptionRejectionReason,
      });
    } else if (st === 'ACTIF') {
      if (
        hasRealPayment ||
        p.activationSource === 'AUTO_PAIEMENT' ||
        p.activationSource === 'ADMIN_MANUAL'
      ) {
        activeWithRealPaymentCount += 1;
      } else {
        activeWithoutRealPayment.push({
          id: p.id,
          userId: owner?.id || p.userId || undefined,
          providerId: p.id,
          name: p.name || owner?.name || 'Prestataire',
          category: cat,
          phone: p.phone || owner?.phone || '',
          email: p.email || owner?.email || '',
          createdAt: p.createdAt || owner?.createdAt || '',
          subscriptionStatus: st,
          activationSource: p.activationSource || 'HISTORIQUE_SANS_PREUVE',
          verified: Boolean(p.verified),
          rating: Number(p.rating) || 0,
          reviewCount: Number(p.reviewCount) || 0,
          hasRealPayment: false,
          reason:
            p.activationSource === 'MANUEL_BOSS'
              ? 'Activé gratuitement par le Boss (sans badge ni panneau)'
              : 'Statut ACTIF hérité sans paiement validé trouvé dans la base',
        });
      }
    }
  }

  // Inclure aussi les comptes CLIENT (sans fiche provider) EN ATTENTE
  for (const u of db.users || []) {
    if (isBossOrAdminUser(u)) continue;
    if (u.providerId && (seenProviderIds.has(u.providerId) || providersById.has(u.providerId))) {
      continue;
    }
    const st = String(u.subscriptionStatus || '').trim().toUpperCase();
    if (st === 'EN ATTENTE' || st === 'INACTIF') {
      pendingAccounts.push({
        id: u.id,
        userId: u.id,
        name: u.name || 'Client',
        category: u.role === 'ENTREPRISE' ? 'ENTREPRISE' : u.role === 'PRESTATAIRE' ? 'EXPERT' : 'CLIENT',
        phone: u.phone || '',
        email: u.email || '',
        province: u.province || '',
        commune: u.commune || '',
        matricule: u.matricule || '',
        createdAt: u.createdAt || '',
        subscriptionStatus: st,
        hasPendingPayment: pendingIds.has(u.id),
        rejectionReason: u.activationRejectedReason,
      });
    }
  }

  pendingAccounts.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  activeWithoutRealPayment.sort((a, b) => a.name.localeCompare(b.name, 'fr'));

  return {
    generatedAtIso: new Date().toISOString(),
    exemptAdminCount: exemptAdminAccounts.length,
    exemptAdminAccounts,
    pendingAccounts,
    activeWithoutRealPayment,
    activeWithRealPaymentCount,
    activationLogs: Array.isArray(db.activationLogs) ? db.activationLogs.slice(0, 100) : [],
  };
}

function buildRule33ReportFromDb() {
  const db = getDb();
  const usersById = new Map((db.users || []).map((u) => [u.id, u]));
  const bossUsers = getBossAdminUsers(db);
  const reviewsByProvider = new Map<string, { count: number; comments: number; sumRating: number }>();

  for (const rev of db.reviews || []) {
    const pid = String(rev.providerId || '');
    if (!pid) continue;
    const prev = reviewsByProvider.get(pid) || { count: 0, comments: 0, sumRating: 0 };
    prev.count += 1;
    prev.sumRating += Math.max(0, Math.min(5, Number(rev.rating) || 0));
    if (String(rev.comment || '').trim().length > 0) prev.comments += 1;
    reviewsByProvider.set(pid, prev);
  }

  // Agrège aussi les likes des publicités actives rattachées à chaque prestataire
  const likesByProvider = new Map<string, number>();
  for (const ad of db.billboardAds || []) {
    const pid = String(ad.providerId || '');
    if (!pid || pid === 'externe-direct') continue;
    const adLikes = Math.max(0, Number(ad.likesCount) || (Array.isArray(ad.likedBy) ? ad.likedBy.length : 0));
    likesByProvider.set(pid, (likesByProvider.get(pid) || 0) + adLikes);
  }

  const providerInputs: Rule33ProviderInput[] = (db.providers || []).map((p) => {
    const isBossOrAdmin = isBossOrAdminProvider(p, usersById, bossUsers);
    const revStats = reviewsByProvider.get(p.id);
    const effectiveReviewCount = Math.max(Number(p.reviewCount) || 0, revStats?.count || 0);
    const effectiveRatingAvg =
      revStats && revStats.count > 0
        ? revStats.sumRating / revStats.count
        : effectiveReviewCount > 0
          ? Number(p.rating) || 0
          : 0;
    const likesCount = likesByProvider.get(p.id) || 0;

    return {
      id: p.id,
      userId: p.userId,
      name: p.name || 'Prestataire',
      profession: p.profession || '',
      category: normalizeRule33Category(p.accountCategory || p.accountType),
      province: p.province || '',
      commune: p.commune || '',
      photoUrl: p.avatarDataUrl || p.photoUrl || '',
      isBossOrAdmin,
      subscriptionStatus: p.subscriptionStatus || 'EN ATTENTE',
      subscriptionEndAt: p.subscriptionEndAt || null,
      activationSource: p.activationSource || null,
      createdAt: p.createdAt || '',
      reviewCount: effectiveReviewCount,
      commentsCount: revStats?.comments || 0,
      ratingAverage: effectiveRatingAvg,
      likesCount,
    };
  });

  const statsMap = db.bibliothequeReadingStats || {};
  const readerInputs: Rule33ReaderStatsInput[] = Object.values(statsMap).map((entry) => {
    const user = usersById.get(entry.readerId);
    const activeLibrarySub = Boolean(
      entry.librarySubscriptionActive ||
        isBossOrAdminUser(user) ||
        (user?.providerId &&
          db.providers?.some(
            (p) =>
              p.id === user.providerId &&
              String(p.subscriptionStatus || '').toUpperCase() === 'ACTIF'
          ))
    );
    return {
      readerId: entry.readerId,
      readerName: entry.readerName || user?.name || 'Lecteur NAYOpro',
      booksOpened: Array.isArray(entry.openedBookIds) ? entry.openedBookIds.length : 0,
      booksCompleted: Array.isArray(entry.completedBookIds) ? entry.completedBookIds.length : 0,
      readingSeconds: Math.max(0, Number(entry.readingSeconds) || 0),
      librarySubscriptionActive: activeLibrarySub,
      lastReadAt: entry.lastReadAt || '',
    };
  });

  return computeRule33MonthlyReport({
    providers: providerInputs,
    readers: readerInputs,
  });
}

function buildRule33CleanupPreviewFromDb(): {
  report: Rule33CleanupPreviewReport;
  providersById: Map<string, StoredProviderRow>;
} {
  const db = getDb();
  const usersById = new Map((db.users || []).map((u) => [u.id, u]));
  const bossUsers = getBossAdminUsers(db);
  const exemptAdminAccounts = collectExemptAdminAccounts(db);
  const reviewsByProvider = new Map<string, { count: number; sumRating: number }>();

  for (const rev of db.reviews || []) {
    const pid = String(rev.providerId || '');
    if (!pid) continue;
    const prev = reviewsByProvider.get(pid) || { count: 0, sumRating: 0 };
    prev.count += 1;
    prev.sumRating += Math.max(0, Math.min(5, Number(rev.rating) || 0));
    reviewsByProvider.set(pid, prev);
  }

  const providers = db.providers || [];
  const providersById = new Map(providers.map((p) => [p.id, p]));
  const candidates: Rule33CleanupCandidate[] = [];
  let compliantCount = 0;
  const nowMs = Date.now();

  for (const p of providers) {
    if (isBossOrAdminProvider(p, usersById, bossUsers)) {
      continue;
    }

    const candidate = evaluateRule33CleanupCandidate(
      {
        id: p.id,
        name: p.name || 'Prestataire',
        profession: p.profession || '',
        category: normalizeRule33Category(p.accountCategory || p.accountType),
        subscriptionStatus: p.subscriptionStatus || 'EN ATTENTE',
        subscriptionEndAt: p.subscriptionEndAt || null,
        activationSource: p.activationSource || null,
        createdAt: p.createdAt || '',
        verified: Boolean(p.verified),
        idVerified: Boolean(p.idVerified),
        verificationTier: p.verificationTier || 'NIVEAU_1',
        rating: Number(p.rating) || 0,
        reviewCount: Number(p.reviewCount) || 0,
      },
      reviewsByProvider.get(p.id),
      false,
      nowMs
    );

    if (candidate) {
      candidates.push(candidate);
    } else {
      compliantCount += 1;
    }
  }

  return {
    report: {
      generatedAtIso: new Date(nowMs).toISOString(),
      totalScanned: providers.length,
      exemptAdminCount: exemptAdminAccounts.length,
      exemptAdminAccounts,
      compliantCount,
      flaggedCount: candidates.length,
      candidates,
    },
    providersById,
  };
}

export function registerRule33MeritRoutes(app: Express): void {
  // LECTURE PUBLIQUE DES GAGNANTS DU MOIS (sans email ni téléphone privé)
  app.get('/api/public/rule33/winners', (_req: Request, res: Response) => {
    try {
      const report = buildRule33ReportFromDb();
      const sanitizeWinner = (w: (typeof report.winnersByCategory)['EXPERT']) =>
        w
          ? {
              id: w.id,
              name: w.name,
              profession: w.profession,
              category: w.category,
              province: w.province,
              commune: w.commune,
              photoUrl: w.photoUrl,
              ratingAverage: w.ratingAverage,
              reviewCount: w.reviewCount,
              likesCount: w.likesCount,
              meritScore: w.meritScore,
            }
          : null;

      res.json({
        ok: true,
        monthKey: report.monthKey,
        mode: report.mode,
        winnersByCategory: {
          EXPERT: sanitizeWinner(report.winnersByCategory.EXPERT),
          VENDEUR: sanitizeWinner(report.winnersByCategory.VENDEUR),
          FOURNISSEUR: sanitizeWinner(report.winnersByCategory.FOURNISSEUR),
          ENTREPRISE: sanitizeWinner(report.winnersByCategory.ENTREPRISE),
        },
        bestReader: report.bestReader
          ? {
              readerName: report.bestReader.readerName,
              booksOpened: report.bestReader.booksOpened,
              booksCompleted: report.bestReader.booksCompleted,
              readingMinutes: report.bestReader.readingMinutes,
              readerScore: report.bestReader.readerScore,
            }
          : null,
      });
    } catch (err) {
      console.error('Erreur GET /api/public/rule33/winners:', err);
      res.status(500).json({ error: 'Erreur calcul classement Règle 33.' });
    }
  });

  // LECTURE ADMIN COMPLÈTE (Le Boss consulte ; le système seul décide)
  app.get('/api/admin/rule33/ranking', requireAuth, requireRole('ADMIN'), (_req: AuthenticatedRequest, res: Response) => {
    try {
      const report = buildRule33ReportFromDb();
      res.json({ ok: true, report });
    } catch (err) {
      console.error('Erreur GET /api/admin/rule33/ranking:', err);
      res.status(500).json({ error: 'Erreur chargement rapport Règle 33.' });
    }
  });

  // APERÇU NETTOYAGE RÉTROACTIF RÈGLE 33 (ne modifie rien tant que le Boss n'a pas validé)
  app.get(
    '/api/admin/rule33/cleanup-preview',
    requireAuth,
    requireRole('ADMIN'),
    (_req: AuthenticatedRequest, res: Response) => {
      try {
        const { report } = buildRule33CleanupPreviewFromDb();
        res.json({ ok: true, report });
      } catch (err) {
        console.error('Erreur GET /api/admin/rule33/cleanup-preview:', err);
        res.status(500).json({ error: 'Erreur analyse des anciens comptes Règle 33.' });
      }
    }
  );

  // APPLICATION NETTOYAGE RÉTROACTIF RÈGLE 33 (uniquement après validation explicite du Boss)
  app.post(
    '/api/admin/rule33/cleanup-apply',
    requireAuth,
    requireRole('ADMIN'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (req.body?.confirmBossValidation !== true) {
          res.status(400).json({
            error: 'Validation explicite du Boss requise avant toute modification des anciens comptes.',
          });
          return;
        }

        const requestedIds = Array.isArray(req.body?.selectedIds)
          ? new Set(req.body.selectedIds.map((v: unknown) => String(v || '').trim()).filter(Boolean))
          : null;

        const db = getDb();
        const { report, providersById } = buildRule33CleanupPreviewFromDb();
        const targets = requestedIds
          ? report.candidates.filter((c) => requestedIds.has(c.id))
          : report.candidates;

        if (targets.length === 0) {
          res.json({
            ok: true,
            updatedCount: 0,
            updatedIds: [],
            auditConfirmed: false,
            message: 'Aucun compte non conforme à nettoyer.',
          });
          return;
        }

        const updatedIds: string[] = [];
        const updatedNames: string[] = [];
        for (const candidate of targets) {
          const prov = providersById.get(candidate.id);
          if (!prov) continue;
          prov.verified = candidate.proposedActions.verified;
          prov.idVerified = candidate.proposedActions.idVerified;
          prov.verificationTier = candidate.proposedActions.verificationTier as typeof prov.verificationTier;
          prov.rating = candidate.proposedActions.rating;
          prov.reviewCount = candidate.proposedActions.reviewCount;
          updatedIds.push(candidate.id);
          updatedNames.push(candidate.name);
        }

        if (updatedIds.length > 0) {
          saveDatabase(db);
          const storedAdmin = req.authUser?.id
            ? db.users?.find((u) => u.id === req.authUser?.id)
            : undefined;
          const actorName = storedAdmin?.name || req.authUser?.email || 'Boss NAYOpro';
          const summaryNames = updatedNames.slice(0, 6).join(', ');
          const extraCount = updatedNames.length > 6 ? ` (+${updatedNames.length - 6})` : '';
          addAdminLog(
            'Nettoyage rétroactif Règle 33 (validé par le Boss)',
            `${updatedIds.length} compte(s) nettoyé(s) : ${summaryNames}${extraCount}`,
            actorName
          );

          let auditConfirmed = false;
          let auditError: string | undefined;
          try {
            const auditRes = await appendR32AuditJournalEntry(
              {
                settingKey: 'regle33_cleanup',
                settingLabel: 'Nettoyage rétroactif anciens comptes (Règle 33)',
                firestorePath: 'providers (serveur)',
                oldValue: `${updatedIds.length} compte(s) avec badges ou fausses notes sans mérite`,
                newValue: `Nettoyés sur validation Boss : ${summaryNames}${extraCount}`,
                actor: {
                  uid: req.authUser?.id || 'admin',
                  email: req.authUser?.email || storedAdmin?.email || 'admin@nayopro.pro',
                  name: actorName,
                },
                source: 'admin_rule33_cleanup_apply',
              },
              { firebaseIdToken: extractFirebaseIdTokenFromRequest(req) }
            );
            auditConfirmed = Boolean(auditRes.ok && auditRes.firestoreConfirmed);
            if (!auditConfirmed) auditError = auditRes.error;
          } catch (err) {
            auditError = err instanceof Error ? err.message : 'Journal Firestore indisponible.';
          }

          res.json({
            ok: true,
            updatedCount: updatedIds.length,
            updatedIds,
            auditConfirmed,
            ...(auditError ? { auditError } : {}),
          });
          return;
        }

        res.json({ ok: true, updatedCount: 0, updatedIds: [], auditConfirmed: false });
      } catch (err) {
        console.error('Erreur POST /api/admin/rule33/cleanup-apply:', err);
        res.status(500).json({ error: 'Erreur lors du nettoyage rétroactif Règle 33.' });
      }
    }
  );

  // VUE D'ENSEMBLE ACTIVATIONS : Boss exemptés + EN ATTENTE + ACTIF sans paiement + journal
  app.get(
    '/api/admin/rule33/activation-overview',
    requireAuth,
    requireRole('ADMIN'),
    (_req: AuthenticatedRequest, res: Response) => {
      try {
        const overview = buildRule33ActivationOverviewFromDb();
        res.json({ ok: true, overview });
      } catch (err) {
        console.error('Erreur GET /api/admin/rule33/activation-overview:', err);
        res.status(500).json({ error: 'Erreur chargement du centre d’activation.' });
      }
    }
  );

  // DÉCISION BOSS SUR UN COMPTE EN ATTENTE (Activer gratuit sans badge / Refuser / Repasser EN ATTENTE)
  app.post(
    '/api/admin/rule33/accounts/decision',
    requireAuth,
    requireRole('ADMIN'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        const decisionRaw = sanitizeText(req.body?.decision, 30).toUpperCase();
        const reason = sanitizeText(req.body?.reason, 220);
        const userId = sanitizeText(req.body?.userId, 120);
        const providerId = sanitizeText(req.body?.providerId, 120);

        if (
          decisionRaw !== 'ACTIVER_GRATUIT' &&
          decisionRaw !== 'REFUSER' &&
          decisionRaw !== 'PASSER_EN_ATTENTE'
        ) {
          res.status(400).json({ error: 'Décision invalide.' });
          return;
        }

        const db = getDb();
        const user = userId
          ? db.users.find((u) => u.id === userId)
          : providerId
            ? db.users.find((u) => u.providerId === providerId)
            : undefined;
        const provider = providerId
          ? db.providers.find((p) => p.id === providerId)
          : user?.providerId
            ? db.providers.find((p) => p.id === user.providerId)
            : undefined;

        if (!user && !provider) {
          res.status(404).json({ error: 'Compte introuvable.' });
          return;
        }

        const bossUsers = getBossAdminUsers(db);
        const usersById = new Map((db.users || []).map((u) => [u.id, u]));
        if (
          (user && isBossOrAdminUser(user)) ||
          (provider && isBossOrAdminProvider(provider, usersById, bossUsers))
        ) {
          res.status(400).json({ error: 'Le compte Boss/Admin est exempté et protégé.' });
          return;
        }

        const storedAdmin = req.authUser?.id
          ? db.users?.find((u) => u.id === req.authUser?.id)
          : undefined;
        const actorName = storedAdmin?.name || req.authUser?.email || 'Boss NAYOpro';
        const nowIso = new Date().toISOString();
        const targetName = provider?.name || user?.name || 'Membre';
        const targetCategory = provider?.accountCategory || user?.role || 'CLIENT';

        let logSource: 'MANUEL_BOSS' | 'REFUSE_BOSS' | 'PASSAGE_EN_ATTENTE' = 'MANUEL_BOSS';
        let logNote = '';

        if (decisionRaw === 'ACTIVER_GRATUIT') {
          logSource = 'MANUEL_BOSS';
          logNote = 'Activation gratuite manuelle par le Boss (sans badge vérifié ni panneau — Règle 33)';
          if (user) {
            user.suspended = false;
            user.subscriptionStatus = 'ACTIF';
            user.subscriptionStartAt = nowIso;
            user.subscriptionEndAt = null;
            user.activationSource = 'MANUEL_BOSS';
            user.activatedAt = nowIso;
            user.activatedBy = actorName;
            user.activationRejectedReason = undefined;
          }
          if (provider) {
            provider.subscriptionStatus = 'ACTIF';
            provider.subscriptionStartAt = nowIso;
            provider.subscriptionEndAt = null;
            // Règle d'activation Boss #6 : activé gratuitement != vérifié ni panneau
            provider.verified = false;
            provider.idVerified = false;
            provider.verificationTier = 'NIVEAU_1';
            provider.activationSource = 'MANUEL_BOSS';
            provider.activatedAt = nowIso;
            provider.activatedBy = actorName;
            provider.activationRejectedReason = undefined;
            provider.subscriptionRejectionReason = undefined;
          }
        } else if (decisionRaw === 'REFUSER') {
          logSource = 'REFUSE_BOSS';
          logNote = reason || 'Refusé par le Boss';
          if (user) {
            user.subscriptionStatus = 'INACTIF';
            user.activationSource = 'REFUSE_BOSS';
            user.activationRejectedReason = logNote;
          }
          if (provider) {
            provider.subscriptionStatus = 'INACTIF';
            provider.activationSource = 'REFUSE_BOSS';
            provider.activationRejectedReason = logNote;
            provider.subscriptionRejectionReason = logNote;
            provider.verified = false;
            provider.dispoNow = false;
          }
        } else {
          logSource = 'PASSAGE_EN_ATTENTE';
          logNote = reason || 'Repassé EN ATTENTE par le Boss';
          if (user) {
            user.subscriptionStatus = 'EN ATTENTE';
            user.activationSource = 'EN_ATTENTE';
          }
          if (provider) {
            provider.subscriptionStatus = 'EN ATTENTE';
            provider.activationSource = 'EN_ATTENTE';
            provider.verified = false;
            provider.dispoNow = false;
          }
        }

        const logEntry = recordAccountActivationLog({
          targetUserId: user?.id,
          targetProviderId: provider?.id,
          targetName,
          targetCategory,
          source: logSource,
          actorName,
          actorEmail: req.authUser?.email || storedAdmin?.email,
          note: logNote,
        });
        addAdminLog(`Décision activation (${decisionRaw})`, `${targetName} (${targetCategory})`, actorName);
        saveDatabase(db);

        let auditConfirmed = false;
        try {
          const auditRes = await appendR32AuditJournalEntry(
            {
              settingKey: 'activation_compte',
              settingLabel: `Activation compte (${targetCategory})`,
              firestorePath: `accounts/${provider?.id || user?.id}`,
              oldValue: 'EN ATTENTE / précédent',
              newValue: `${decisionRaw} — ${targetName} (${logNote})`,
              actor: {
                uid: req.authUser?.id || 'admin',
                email: req.authUser?.email || storedAdmin?.email || 'admin@nayopro.pro',
                name: actorName,
              },
              source: 'admin_rule33_account_decision',
            },
            { firebaseIdToken: extractFirebaseIdTokenFromRequest(req) }
          );
          auditConfirmed = Boolean(auditRes.ok && auditRes.firestoreConfirmed);
        } catch {
          // non bloquant : la trace locale activationLogs et adminLogs est déjà persistée
        }

        res.json({
          ok: true,
          logEntry,
          auditConfirmed,
          overview: buildRule33ActivationOverviewFromDb(),
        });
      } catch (err) {
        console.error('Erreur POST /api/admin/rule33/accounts/decision:', err);
        res.status(500).json({ error: 'Erreur lors de la décision sur ce compte.' });
      }
    }
  );

  // AUDIT COMPTES ACTIF SANS PAIEMENT RÉEL (rien ne change sans validation explicite du Boss)
  app.post(
    '/api/admin/rule33/unpaid-active/apply',
    requireAuth,
    requireRole('ADMIN'),
    async (req: AuthenticatedRequest, res: Response) => {
      try {
        if (req.body?.confirmBossValidation !== true) {
          res.status(400).json({
            error: 'Validation explicite du Boss requise avant toute modification.',
          });
          return;
        }
        const rawDecisions = Array.isArray(req.body?.decisions) ? req.body.decisions : [];
        if (rawDecisions.length === 0) {
          res.json({ ok: true, updatedCount: 0, keptFreeCount: 0, movedPendingCount: 0 });
          return;
        }

        const db = getDb();
        const usersById = new Map((db.users || []).map((u) => [u.id, u]));
        const bossUsers = getBossAdminUsers(db);
        const storedAdmin = req.authUser?.id
          ? db.users?.find((u) => u.id === req.authUser?.id)
          : undefined;
        const actorName = storedAdmin?.name || req.authUser?.email || 'Boss NAYOpro';
        const nowIso = new Date().toISOString();

        let keptFreeCount = 0;
        let movedPendingCount = 0;

        for (const item of rawDecisions) {
          const providerId = sanitizeText(item?.providerId, 120);
          const userId = sanitizeText(item?.userId, 120);
          const action = sanitizeText(item?.action, 30).toUpperCase();
          if (action !== 'GARDER_BOSS_GRATUIT' && action !== 'PASSER_EN_ATTENTE') continue;

          const provider = providerId ? db.providers.find((p) => p.id === providerId) : undefined;
          const user = userId
            ? db.users.find((u) => u.id === userId)
            : provider?.userId
              ? db.users.find((u) => u.id === provider.userId)
              : undefined;
          if (!provider && !user) continue;
          if (
            (user && isBossOrAdminUser(user)) ||
            (provider && isBossOrAdminProvider(provider, usersById, bossUsers))
          ) {
            continue;
          }

          const targetName = provider?.name || user?.name || 'Membre';
          const targetCategory = provider?.accountCategory || user?.role || 'EXPERT';

          if (action === 'GARDER_BOSS_GRATUIT') {
            if (provider) {
              provider.subscriptionStatus = 'ACTIF';
              provider.activationSource = 'MANUEL_BOSS';
              provider.activatedAt = nowIso;
              provider.activatedBy = actorName;
              provider.verified = false;
              provider.idVerified = false;
              provider.verificationTier = 'NIVEAU_1';
            }
            if (user) {
              user.subscriptionStatus = 'ACTIF';
              user.activationSource = 'MANUEL_BOSS';
              user.activatedAt = nowIso;
              user.activatedBy = actorName;
            }
            recordAccountActivationLog({
              targetUserId: user?.id,
              targetProviderId: provider?.id,
              targetName,
              targetCategory,
              source: 'MANUEL_BOSS',
              actorName,
              note: 'Audit comptes existants : maintenu activé gratuitement par le Boss (sans badge ni panneau)',
            });
            keptFreeCount += 1;
          } else {
            if (provider) {
              provider.subscriptionStatus = 'EN ATTENTE';
              provider.activationSource = 'EN_ATTENTE';
              provider.verified = false;
              provider.idVerified = false;
              provider.verificationTier = 'NIVEAU_1';
              provider.dispoNow = false;
            }
            if (user) {
              user.subscriptionStatus = 'EN ATTENTE';
              user.activationSource = 'EN_ATTENTE';
            }
            recordAccountActivationLog({
              targetUserId: user?.id,
              targetProviderId: provider?.id,
              targetName,
              targetCategory,
              source: 'PASSAGE_EN_ATTENTE',
              actorName,
              note: 'Audit comptes existants : repassé EN ATTENTE par le Boss (paiement requis)',
            });
            movedPendingCount += 1;
          }
        }

        const updatedCount = keptFreeCount + movedPendingCount;
        if (updatedCount > 0) {
          addAdminLog(
            'Audit comptes ACTIF sans paiement (validé Boss)',
            `${keptFreeCount} gardé(s) gratuit(s) Boss, ${movedPendingCount} passé(s) EN ATTENTE`,
            actorName
          );
          saveDatabase(db);
        }

        res.json({
          ok: true,
          updatedCount,
          keptFreeCount,
          movedPendingCount,
          overview: buildRule33ActivationOverviewFromDb(),
        });
      } catch (err) {
        console.error('Erreur POST /api/admin/rule33/unpaid-active/apply:', err);
        res.status(500).json({ error: 'Erreur lors de la mise à jour des comptes.' });
      }
    }
  );

  // ENREGISTREMENT RÉEL DE LECTURE BIBLIOTHÈQUE (temps lu même pour un grand livre non terminé)
  app.post('/api/bibliotheque/reading-session', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const bookId = sanitizeText(req.body?.bookId, 120);
      const rawSeconds = Math.floor(Number(req.body?.elapsedSeconds) || 0);
      const completed = Boolean(req.body?.completed);
      const readerEmail = sanitizeText(req.body?.readerEmail, 160).toLowerCase();

      if (!bookId) {
        res.status(400).json({ error: 'bookId requis.' });
        return;
      }

      const readerId = req.authUser?.id || (readerEmail && readerEmail !== 'visiteur' ? `email:${readerEmail}` : '');
      if (!readerId) {
        res.json({ ok: true, recorded: false, reason: 'VISITEUR_ANON' });
        return;
      }

      const db = getDb();
      if (!db.bibliothequeReadingStats) {
        db.bibliothequeReadingStats = {};
      }
      const user = req.authUser;
      const storedUser = user?.id ? db.users?.find((u) => u.id === user.id) : undefined;
      const existing = db.bibliothequeReadingStats[readerId] || {
        readerId,
        readerName: storedUser?.name || (readerEmail ? readerEmail.split('@')[0] : 'Lecteur NAYOpro'),
        openedBookIds: [],
        completedBookIds: [],
        readingSeconds: 0,
        librarySubscriptionActive: false,
        lastReadAt: new Date().toISOString(),
      };

      const safeDelta = Math.max(0, Math.min(300, rawSeconds)); // max 5 min par battement
      if (!existing.openedBookIds.includes(bookId)) {
        existing.openedBookIds.push(bookId);
      }
      if (completed && !existing.completedBookIds.includes(bookId)) {
        existing.completedBookIds.push(bookId);
      }
      existing.readingSeconds += safeDelta;
      existing.lastReadAt = new Date().toISOString();

      // Abonnement bibliothèque vérifié côté serveur si présent sur le compte
      const hasPaidBook = Array.isArray((db as Record<string, any>).bibliothequeAchats)
        ? (db as Record<string, any>).bibliothequeAchats.some(
            (a: Record<string, unknown>) =>
              String(a.userId || '') === readerId ||
              (readerEmail && String(a.userEmail || '').toLowerCase() === readerEmail)
          )
        : false;
      const hasActiveProviderSub = Boolean(
        storedUser?.providerId &&
          db.providers?.some(
            (p) =>
              p.id === storedUser.providerId &&
              String(p.subscriptionStatus || '').toUpperCase() === 'ACTIF'
          )
      );
      if (hasPaidBook || hasActiveProviderSub || user?.role === 'ADMIN') {
        existing.librarySubscriptionActive = true;
      }

      db.bibliothequeReadingStats[readerId] = existing;
      saveDatabase(db);

      res.json({
        ok: true,
        recorded: true,
        booksOpened: existing.openedBookIds.length,
        booksCompleted: existing.completedBookIds.length,
        readingMinutes: Math.round((existing.readingSeconds / 60) * 10) / 10,
      });
    } catch (err) {
      console.error('Erreur POST /api/bibliotheque/reading-session:', err);
      res.status(500).json({ error: 'Erreur enregistrement lecture.' });
    }
  });
}
