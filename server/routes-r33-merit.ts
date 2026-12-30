import type { Express, Request, Response } from 'express';
import { isBossEmail } from '../shared/boss.ts';
import {
  computeRule33MonthlyReport,
  evaluateRule33CleanupCandidate,
  normalizeRule33Category,
  type Rule33CleanupCandidate,
  type Rule33CleanupPreviewReport,
  type Rule33ProviderInput,
  type Rule33ReaderStatsInput,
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
import { addAdminLog, getDb, saveDatabase } from './store.ts';

function buildRule33ReportFromDb() {
  const db = getDb();
  const usersById = new Map((db.users || []).map((u) => [u.id, u]));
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
    const owner = p.userId ? usersById.get(p.userId) : undefined;
    const isBossOrAdmin = Boolean(
      owner?.role === 'ADMIN' ||
        isBossEmail(owner?.email) ||
        isBossEmail(p.email)
    );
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
        user?.role === 'ADMIN' ||
        isBossEmail(user?.email) ||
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
  providersById: Map<string, ReturnType<typeof getDb>['providers'][number]>;
} {
  const db = getDb();
  const usersById = new Map((db.users || []).map((u) => [u.id, u]));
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
  let exemptAdminCount = 0;
  let compliantCount = 0;
  const nowMs = Date.now();

  for (const p of providers) {
    const owner = p.userId ? usersById.get(p.userId) : undefined;
    const isBossOrAdmin = Boolean(
      owner?.role === 'ADMIN' || isBossEmail(owner?.email) || isBossEmail(p.email)
    );
    if (isBossOrAdmin) {
      exemptAdminCount += 1;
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
      exemptAdminCount,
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
