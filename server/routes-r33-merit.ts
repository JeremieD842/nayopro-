import type { Express, Request, Response } from 'express';
import { isBossEmail } from '../shared/boss.ts';
import {
  computeRule33MonthlyReport,
  normalizeRule33Category,
  type Rule33ProviderInput,
  type Rule33ReaderStatsInput,
} from '../shared/rule33Merit.ts';
import {
  type AuthenticatedRequest,
  optionalAuth,
  requireAuth,
  requireRole,
  sanitizeText,
} from './serverContext.ts';
import { getDb, saveDatabase } from './store.ts';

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
