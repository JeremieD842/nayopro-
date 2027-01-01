// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md
import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { getDb, saveDatabase } from './store.ts';
import {
  type AuthenticatedRequest,
  checkPublicActionRateLimit,
  getClientFingerprint,
  isSafeAttachmentDataUrl,
  optionalAuth,
  requireAuth,
  requireRole,
  sanitizeText,
} from './serverContext.ts';

function isSafeBookCoverUrl(val: unknown): string {
  const s = typeof val === 'string' ? val.trim() : '';
  if (!s) return '';
  if (s.startsWith('https://') || s.startsWith('http://')) return s.slice(0, 600);
  return isSafeAttachmentDataUrl(s) ? s.slice(0, 600) : '';
}

function isSafeSignatureDataUrl(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const s = val.trim();
  if (!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(s)) return null;
  if (s.length > 300_000) return null;
  return s;
}

function sanitizePublicBook(book: Record<string, any>) {
  const {
    authorEmail: _ae,
    authorPhone: _ap,
    authorUserId: _au,
    handwrittenSignatureData: _sig,
    _seenViewKeys: _seen,
    adminComment: _ac,
    ...publicFields
  } = book;
  return publicFields;
}

export function registerBibliothequeRoutes(app: Express): void {
  // 1. Liste publique des livres validés (STATUT === 'APPROVED'), sans email/téléphone/signature privés
  app.get('/api/bibliotheque/books', (_req: Request, res: Response) => {
    try {
      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      const approved = db.bibliothequeLivres
        .filter((b) => b.status === 'APPROVED')
        .map((b) => sanitizePublicBook(b as Record<string, any>));
      res.json(approved);
    } catch (err) {
      console.error('Erreur GET /api/bibliotheque/books:', err);
      res.status(500).json({ error: 'Erreur chargement bibliothèque.' });
    }
  });

  // 2. Dépôt de livre par un auteur (avec prix CDF/USD, département, sous-service, signature manuscrite)
  app.post('/api/bibliotheque/books', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const {
        title,
        subtitle,
        authorName,
        publisher,
        coverUrl,
        summary,
        language,
        category,
        departmentId,
        subServiceId,
        priceCdf,
        priceUsd,
        publicationDate,
        keywords,
        rightsDeclaration,
        handwrittenSignatureData,
        authorEmail,
        authorPhone,
      } = req.body || {};

      if (!title || !authorName || !summary || !language || !category || !rightsDeclaration || !handwrittenSignatureData) {
        res.status(400).json({ error: 'Champs obligatoires manquants, déclaration de droits ou signature manuscrite absente.' });
        return;
      }

      const fp = getClientFingerprint(req, req.authUser?.id);
      const submitRate = checkPublicActionRateLimit(`bib-book-submit:${fp}`, 5, 60 * 60 * 1000);
      if (!submitRate.allowed) {
        res.status(429).json({
          error: `Limite atteinte : max 5 dépôts par heure. Réessayez dans ${Math.ceil(submitRate.retryAfterSec / 60)} min.`,
          retryAfterSec: submitRate.retryAfterSec,
        });
        return;
      }

      const safeSignature = isSafeSignatureDataUrl(handwrittenSignatureData);
      if (!safeSignature) {
        res.status(400).json({ error: 'Format de signature manuscrite invalide (image PNG, JPEG ou WEBP requise).' });
        return;
      }

      const safePriceCdf = Number.isFinite(Number(priceCdf)) ? Math.max(0, Math.min(100_000_000, Math.round(Number(priceCdf)))) : 0;
      const safePriceUsd = Number.isFinite(Number(priceUsd)) ? Math.max(0, Math.min(100_000, Math.round(Number(priceUsd) * 100) / 100)) : 0;

      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      if (!db.bibliothequeAuteurs) db.bibliothequeAuteurs = [];

      if (req.authUser?.id) {
        const caller = db.users.find((u) => u.id === req.authUser!.id);
        if (caller?.suspended) {
          res.status(403).json({ error: 'Compte suspendu : dépôt d’ouvrage bloqué.' });
          return;
        }
      }

      const normEmail = authorEmail ? sanitizeText(authorEmail, 160).toLowerCase() : '';
      const authorBooks = db.bibliothequeLivres.filter((b: Record<string, any>) => {
        if (req.authUser?.id && b.authorUserId) return b.authorUserId === req.authUser.id;
        if (normEmail && b.authorEmail) return String(b.authorEmail).toLowerCase() === normEmail;
        return false;
      });
      const pendingBooks = authorBooks.filter(
        (b: Record<string, any>) => b.status === 'PENDING' || b.status === 'CHANGES_REQUESTED'
      );
      const isAdminCaller = req.authUser?.role === 'ADMIN';
      if (!isAdminCaller && pendingBooks.length >= 10) {
        res.status(403).json({
          code: 'QUOTA_EXCEEDED',
          error: 'Quota atteint : maximum 10 ouvrages en attente de validation par auteur.',
        });
        return;
      }
      if (!isAdminCaller && authorBooks.length >= 50) {
        res.status(403).json({
          code: 'QUOTA_EXCEEDED',
          error: 'Quota atteint : maximum 50 ouvrages déposés par auteur.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      const uniqueRef = `BIB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const nowObj = new Date();
      const dateStr = nowObj.toISOString().split('T')[0];
      const timeStr = nowObj.toTimeString().split(' ')[0];

      const newBook = {
        id: `book-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        title: sanitizeText(title, 200),
        subtitle: subtitle ? sanitizeText(subtitle, 240) : '',
        authorName: sanitizeText(authorName, 160),
        publisher: publisher ? sanitizeText(publisher, 160) : '',
        coverUrl: isSafeBookCoverUrl(coverUrl),
        summary: sanitizeText(summary, 2500),
        language: sanitizeText(language, 20),
        category: sanitizeText(category, 100),
        departmentId: departmentId ? sanitizeText(departmentId, 60) : 'general',
        subServiceId: subServiceId ? sanitizeText(subServiceId, 100) : 'general',
        priceCdf: safePriceCdf,
        priceUsd: safePriceUsd,
        publicationDate: publicationDate ? sanitizeText(publicationDate, 40) : dateStr,
        keywords: Array.isArray(keywords) ? keywords.map((k) => sanitizeText(k, 40)).filter(Boolean).slice(0, 20) : [],
        rightsDeclaration: Boolean(rightsDeclaration),
        handwrittenSignatureData: safeSignature,
        signatureMeta: {
          date: dateStr,
          time: timeStr,
          versionDeclaration: 'V2.0-NAYOPRO-BIB',
          uniqueReference: uniqueRef,
        },
        authorUserId: req.authUser?.id || '',
        authorEmail: authorEmail ? sanitizeText(authorEmail, 160) : '',
        authorPhone: authorPhone ? sanitizeText(authorPhone, 40) : '',
        status: 'PENDING' as const, // Aucun livre visible sans validation Admin
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      db.bibliothequeLivres.unshift(newBook);
      saveDatabase(db);

      res.status(201).json({
        ok: true,
        message: 'Dépôt enregistré avec succès. En attente de validation par l’Administration.',
        bookId: newBook.id,
        reference: uniqueRef,
      });
    } catch (err) {
      console.error('Erreur POST /api/bibliotheque/books:', err);
      res.status(500).json({ error: 'Erreur lors de l’enregistrement du dépôt.' });
    }
  });

  // 3. Admin : Voir les livres en attente de validation
  app.get('/api/admin/bibliotheque/pending', requireAuth, requireRole('ADMIN'), (_req: Request, res: Response) => {
    try {
      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      const pending = db.bibliothequeLivres.filter((b) => b.status === 'PENDING' || b.status === 'CHANGES_REQUESTED');
      res.json(pending);
    } catch (err) {
      console.error('Erreur GET /api/admin/bibliotheque/pending:', err);
      res.status(500).json({ error: 'Erreur chargement des dépôts en attente.' });
    }
  });

  // 4. Admin : Valider, rejeter ou demander des corrections
  app.post('/api/admin/bibliotheque/validate', requireAuth, requireRole('ADMIN'), (req: Request, res: Response) => {
    try {
      const { bookId, action, adminComment } = req.body || {};
      if (!bookId || !['APPROVE', 'REJECT', 'REQUEST_CHANGES'].includes(action)) {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }

      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      const book = db.bibliothequeLivres.find((b) => b.id === bookId);
      if (!book) {
        res.status(404).json({ error: 'Livre introuvable.' });
        return;
      }

      const nowIso = new Date().toISOString();
      if (action === 'APPROVE') {
        book.status = 'APPROVED';
      } else if (action === 'REJECT') {
        book.status = 'REJECTED';
      } else if (action === 'REQUEST_CHANGES') {
        book.status = 'CHANGES_REQUESTED';
      }

      book.adminComment = adminComment ? String(adminComment).trim() : '';
      book.updatedAt = nowIso;
      saveDatabase(db);

      res.json({ ok: true, message: `Statut du livre mis à jour: ${book.status}`, book });
    } catch (err) {
      console.error('Erreur POST /api/admin/bibliotheque/validate:', err);
      res.status(500).json({ error: 'Erreur lors de la validation du livre.' });
    }
  });

  // 5. Achat de livre / Ajout à Mes Livres (CDF / USD) — strictement authentifié et rattaché au compte connecté
  app.post('/api/bibliotheque/buy', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const { bookId, userEmail, currency, amount } = req.body || {};
      if (!bookId) {
        res.status(400).json({ error: 'Identifiant du livre manquant.' });
        return;
      }

      const db = getDb();
      if (!db.bibliothequeAchats) db.bibliothequeAchats = [];
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];

      const caller = db.users.find((u) => u.id === req.authUser!.id);
      if (!caller) {
        res.status(404).json({ error: 'Compte utilisateur introuvable.' });
        return;
      }
      const callerEmail = (caller.email || req.authUser?.email || '').trim().toLowerCase();
      const requestedEmail = typeof userEmail === 'string' ? userEmail.trim().toLowerCase() : '';
      if (
        requestedEmail &&
        req.authUser!.role !== 'ADMIN' &&
        callerEmail &&
        requestedEmail !== callerEmail
      ) {
        res.status(403).json({ error: 'Accès refusé : impossible d’acheter au nom d’un autre compte.' });
        return;
      }

      const book = db.bibliothequeLivres.find((b) => b.id === bookId && b.status === 'APPROVED');
      if (!book) {
        res.status(404).json({ error: 'Ouvrage introuvable ou non validé.' });
        return;
      }

      const bookPriceUsd = Math.max(0, Number(book.priceUsd) || 0);
      const bookPriceCdf = Math.max(0, Number(book.priceCdf) || 0);
      const isPaidBook = bookPriceUsd > 0 || bookPriceCdf > 0;
      const requestedCurrency = sanitizeText(currency, 10).toUpperCase() === 'CDF' ? 'CDF' : 'USD';
      const authoritativeAmount = requestedCurrency === 'CDF' ? bookPriceCdf : bookPriceUsd;
      void amount; // Ne jamais faire confiance au montant envoyé par le navigateur

      if (isPaidBook && req.authUser!.role !== 'ADMIN') {
        res.status(402).json({
          error:
            "Paiement vérifié requis : l'achat direct d'un livre payant n'est pas encore activé automatiquement sans validation Mobile Money par l'Administration NAYOpro. Aucun débit ni achat n'a été confirmé.",
          code: 'PAYMENT_VERIFICATION_REQUIRED',
          authoritativePriceUsd: bookPriceUsd,
          authoritativePriceCdf: bookPriceCdf,
        });
        return;
      }

      const purchaseEmail = callerEmail || requestedEmail || caller.phone || caller.id;
      const alreadyOwned = db.bibliothequeAchats.find(
        (p) => p.bookId === bookId && (p.userId === caller.id || (purchaseEmail && String(p.userEmail || '').trim().toLowerCase() === purchaseEmail))
      );
      if (alreadyOwned) {
        res.json({ ok: true, message: 'Cet ouvrage est déjà présent dans votre bibliothèque personnelle.', purchaseId: alreadyOwned.id, alreadyOwned: true });
        return;
      }

      const purchaseRecord = {
        id: `purch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        bookId,
        userId: caller.id,
        userEmail: purchaseEmail,
        currency: requestedCurrency,
        amount: authoritativeAmount,
        paymentStatus: isPaidBook ? 'ADMIN_GRANTED' : 'FREE',
        purchasedAt: new Date().toISOString(),
      };

      db.bibliothequeAchats.unshift(purchaseRecord);
      saveDatabase(db);

      res.json({ ok: true, message: 'Ouvrage gratuit ajouté à votre bibliothèque personnelle.', purchaseId: purchaseRecord.id });
    } catch (err) {
      console.error('Erreur POST /api/bibliotheque/buy:', err);
      res.status(500).json({ error: 'Erreur lors du traitement de l’achat.' });
    }
  });

  // 6. Mes Livres (Ouvrages achetés par l'utilisateur connecté ou déposés par lui — strictement propriétaire ou Admin)
  app.get('/api/bibliotheque/my-books', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const db = getDb();
      if (!db.bibliothequeAchats) db.bibliothequeAchats = [];
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];

      const caller = db.users.find((u) => u.id === req.authUser!.id);
      if (!caller) {
        res.status(404).json({ error: 'Compte utilisateur introuvable.' });
        return;
      }
      const isAdmin = req.authUser!.role === 'ADMIN';
      const callerEmail = (caller.email || req.authUser?.email || '').trim().toLowerCase();
      const queryEmail = typeof req.query.email === 'string' ? req.query.email.trim().toLowerCase() : '';

      if (!isAdmin && queryEmail && (!callerEmail || queryEmail !== callerEmail)) {
        res.status(403).json({ error: 'Accès refusé aux ouvrages d’un autre utilisateur.' });
        return;
      }

      const targetEmail = isAdmin && queryEmail ? queryEmail : callerEmail;
      const userPurchases = db.bibliothequeAchats.filter(
        (p) =>
          p.userId === caller.id ||
          (targetEmail && String(p.userEmail || '').trim().toLowerCase() === targetEmail)
      );
      const purchasedBookIds = new Set(userPurchases.map((p) => p.bookId));

      const myBooks = db.bibliothequeLivres
        .filter(
          (b) =>
            purchasedBookIds.has(b.id) ||
            (b as { authorUserId?: string }).authorUserId === caller.id ||
            (targetEmail && String(b.authorEmail || '').trim().toLowerCase() === targetEmail)
        )
        .map((b) => sanitizePublicBook(b as Record<string, any>));

      res.json(myBooks);
    } catch (err) {
      console.error('Erreur GET /api/bibliotheque/my-books:', err);
      res.status(500).json({ error: 'Erreur chargement mes livres.' });
    }
  });

  // 7. IA Summary & Recommendations Endpoint
  app.post('/api/bibliotheque/ai-recommend', (req: Request, res: Response) => {
    try {
      const { userInterests, currentCategory } = req.body || {};
      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      const approved = db.bibliothequeLivres.filter((b) => b.status === 'APPROVED');

      // Recommandations intelligentes basées sur catégorie ou mots-clés
      const recommended = approved
        .filter((b) => !currentCategory || b.category === currentCategory || (userInterests && b.summary.toLowerCase().includes(String(userInterests).toLowerCase())))
        .slice(0, 5)
        .map((b) => sanitizePublicBook(b as Record<string, any>));

      res.json({
        recommendations: recommended,
        aiInsight: 'Recommandations ciblées selon vos lectures et les départements Nayo Pro.',
      });
    } catch (err) {
      console.error('Erreur IA Recommandations:', err);
      res.status(500).json({ error: 'Erreur IA.' });
    }
  });

  // 8. Admin seulement : Lister les auteurs inscrits au Bureau
  app.get(
    '/api/admin/bibliotheque/auteurs',
    requireAuth,
    requireRole('ADMIN'),
    (_req: Request, res: Response) => {
      try {
        const db = getDb();
        if (!db.bibliothequeAuteurs) db.bibliothequeAuteurs = [];
        res.json(db.bibliothequeAuteurs);
      } catch (err) {
        console.error('Erreur GET /api/admin/bibliotheque/auteurs:', err);
        res.status(500).json({ error: 'Erreur chargement des auteurs.' });
      }
    }
  );

  // 9. Admin seulement : Inscrire un Auteur au Bureau
  app.post(
    '/api/admin/bibliotheque/auteurs',
    requireAuth,
    requireRole('ADMIN'),
    (req: Request, res: Response) => {
      try {
        const body = req.body || {};
        const nom = typeof body.nom === 'string' ? body.nom.trim().slice(0, 160) : '';
        const email = typeof body.email === 'string' ? body.email.trim().slice(0, 160) : '';
        const telephone = typeof body.telephone === 'string' ? body.telephone.trim().slice(0, 60) : '';
        const pays = typeof body.pays === 'string' ? body.pays.trim().slice(0, 120) : '';

        if (!nom || !email) {
          res.status(400).json({ error: "Mets le nom et l'email." });
          return;
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          res.status(400).json({ error: 'Adresse email invalide.' });
          return;
        }

        const db = getDb();
        if (!db.bibliothequeAuteurs) db.bibliothequeAuteurs = [];

        const newAuteur = {
          id:
            typeof body.firestoreId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.firestoreId)
              ? body.firestoreId
              : `aut-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
          nom,
          email,
          telephone,
          pays,
          role: 'auteur' as const,
          statut: 'actif' as const,
          vues_total_auteur: 0,
          date_inscription: new Date().toISOString(),
          inscrit_par: 'bureau' as const,
        };

        const existingIdx = db.bibliothequeAuteurs.findIndex(
          (a) => String(a?.email || '').toLowerCase() === email.toLowerCase()
        );
        if (existingIdx !== -1) {
          db.bibliothequeAuteurs[existingIdx] = {
            ...db.bibliothequeAuteurs[existingIdx],
            nom,
            telephone: telephone || db.bibliothequeAuteurs[existingIdx].telephone,
            pays: pays || db.bibliothequeAuteurs[existingIdx].pays,
            statut: 'actif',
          };
          saveDatabase(db);
          res.status(200).json({ ok: true, auteur: db.bibliothequeAuteurs[existingIdx] });
          return;
        }

        db.bibliothequeAuteurs.unshift(newAuteur);
        saveDatabase(db);
        res.status(201).json({ ok: true, auteur: newAuteur });
      } catch (err) {
        console.error('Erreur POST /api/admin/bibliotheque/auteurs:', err);
        res.status(500).json({ error: "Erreur lors de l'inscription de l'auteur." });
      }
    }
  );

  // 10. Compter 1 vue quand quelqu'un lit (1 vue / personne / jour, hors auteur)
  const getTrimestreNow = () => {
    const d = new Date();
    const m = d.getMonth() + 1;
    const t = m <= 3 ? 1 : m <= 6 ? 2 : m <= 9 ? 3 : 4;
    return `${d.getFullYear()}-T${t}`;
  };
  const getTrimestrePrev = () => {
    const d = new Date();
    let y = d.getFullYear();
    let m = d.getMonth() + 1;
    let t = m <= 3 ? 1 : m <= 6 ? 2 : m <= 9 ? 3 : 4;
    t -= 1;
    if (t === 0) {
      t = 4;
      y -= 1;
    }
    return `${y}-T${t}`;
  };

  app.post('/api/bibliotheque/books/:bookId/view', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    try {
      const bookId = sanitizeText(req.params.bookId, 128);
      const { trimestre, date } = req.body || {};
      if (!bookId) {
        res.status(400).json({ error: 'Paramètres manquants.' });
        return;
      }
      const fp = getClientFingerprint(req, req.authUser?.id);
      const viewRate = checkPublicActionRateLimit(`bib-view:${fp}:${bookId}`, 5, 10 * 60 * 1000);
      if (!viewRate.allowed) {
        res.json({ counted: false, throttled: true });
        return;
      }
      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      const book = db.bibliothequeLivres.find((b) => b.id === bookId && b.status === 'APPROVED');
      if (!book) {
        res.status(404).json({ error: 'Livre introuvable ou non publié.' });
        return;
      }
      const callerEmail = String(req.authUser?.email || '').trim().toLowerCase();
      const authorEmail = String(book.authorEmail || '').trim().toLowerCase();
      if (
        (req.authUser?.id && (book as { authorUserId?: string }).authorUserId === req.authUser.id) ||
        (authorEmail && callerEmail && callerEmail === authorEmail)
      ) {
        res.json({ counted: false, vues_total: Number(book.vues_total) || 0 });
        return;
      }
      const cleanUser = req.authUser?.id
        ? `u_${req.authUser.id}`
        : `fp_${crypto.createHash('sha256').update(fp).digest('hex').slice(0, 16)}`;
      const aujourdHui =
        typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
          ? date
          : new Date().toISOString().slice(0, 10);
      const tri = typeof trimestre === 'string' && /^\d{4}-T[1-4]$/.test(trimestre) ? trimestre : getTrimestreNow();
      const vueKey = `${bookId}_${cleanUser}_${aujourdHui}`;
      if (!Array.isArray(book._seenViewKeys)) book._seenViewKeys = [];
      if (book._seenViewKeys.includes(vueKey)) {
        res.json({ counted: false, vues_total: Number(book.vues_total) || 0 });
        return;
      }
      book._seenViewKeys.push(vueKey);
      if (book._seenViewKeys.length > 5000) {
        book._seenViewKeys = book._seenViewKeys.slice(-5000);
      }
      book.vues_total = (Number(book.vues_total) || 0) + 1;
      if (!book.vues_par_trimestre || typeof book.vues_par_trimestre !== 'object') {
        book.vues_par_trimestre = {};
      }
      book.vues_par_trimestre[tri] = (Number(book.vues_par_trimestre[tri]) || 0) + 1;
      saveDatabase(db);
      res.json({ counted: true, vues_total: book.vues_total });
    } catch (err) {
      console.error('Erreur comptage vue livre:', err);
      res.status(500).json({ error: 'Erreur comptage vue.' });
    }
  });

  // 11. Admin : Classement de tous les livres par vues_total
  app.get(
    '/api/admin/bibliotheque/ranking',
    requireAuth,
    requireRole('ADMIN'),
    (_req: Request, res: Response) => {
      try {
        const db = getDb();
        if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
        const tri = getTrimestreNow();
        const ranked = [...db.bibliothequeLivres]
          .map((b) => ({
            id: b.id,
            title: b.title,
            authorName: b.authorName,
            category: b.category,
            status: b.status,
            vues_total: Number(b.vues_total) || 0,
            vues_trimestre: Number(b.vues_par_trimestre?.[tri]) || 0,
          }))
          .sort((a, b) => b.vues_total - a.vues_total);
        res.json(ranked);
      } catch (err) {
        console.error('Erreur GET ranking:', err);
        res.status(500).json({ error: 'Erreur chargement classement.' });
      }
    }
  );

  // 12. Admin : Publier le gagnant du trimestre sur Panneau + TV (7 jours)
  const runPublishQuarterlyWinner = (targetTrimestre?: string) => {
    const db = getDb();
    if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
    const tri = targetTrimestre || getTrimestrePrev();
    const candidates = db.bibliothequeLivres
      .map((b) => ({ book: b, views: Number(b.vues_par_trimestre?.[tri]) || 0 }))
      .filter((x) => x.views > 0)
      .sort((a, b) => b.views - a.views);
    if (candidates.length === 0) return null;
    const winner = candidates[0];
    const now = new Date();
    const fin = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
    const record = {
      livreId: winner.book.id,
      titre: winner.book.title,
      auteur: winner.book.authorName,
      couverture: winner.book.coverUrl || '',
      vues_trimestre: winner.views,
      trimestre: tri,
      badge: 'Livre le plus lu du trimestre',
      type: 'pub_livre_gagnant',
      duree: '7 jours',
      date_debut: now.toISOString(),
      date_fin: fin.toISOString(),
      actif: true,
      automatique: true,
    };
    (db as any).bibliothequeGagnantActuel = record;
    saveDatabase(db);
    return record;
  };

  app.post(
    '/api/admin/bibliotheque/publish-winner',
    requireAuth,
    requireRole('ADMIN'),
    (req: Request, res: Response) => {
      try {
        const tri = typeof req.body?.trimestre === 'string' ? req.body.trimestre.trim() : undefined;
        const winner = runPublishQuarterlyWinner(tri);
        if (!winner) {
          res.status(404).json({ error: `Aucun livre lu trouvé pour ${tri || getTrimestrePrev()}.` });
          return;
        }
        res.json({
          ok: true,
          message: `Gagnant publié sur Panneau + NAYOpro TV pour 7 jours : « ${winner.titre} ».`,
          winner,
        });
      } catch (err) {
        console.error('Erreur publish-winner:', err);
        res.status(500).json({ error: 'Erreur publication gagnant.' });
      }
    }
  );

  // 13. Admin : Vérifier l'expiration automatique après 7 jours
  const runCheckExpiration = () => {
    const db = getDb() as any;
    const current = db.bibliothequeGagnantActuel;
    if (current && current.actif && current.date_fin && new Date(current.date_fin) < new Date()) {
      current.actif = false;
      saveDatabase(db);
      return true;
    }
    return false;
  };

  app.post(
    '/api/admin/bibliotheque/check-expiration',
    requireAuth,
    requireRole('ADMIN'),
    (_req: Request, res: Response) => {
      const expired = runCheckExpiration();
      res.json({ ok: true, expired });
    }
  );

  // Planification légère : expiration quotidienne + gagnant trimestriel le 1er à 00h05
  let lastDailyCheck = '';
  let lastQuarterlyCheck = '';
  const scheduleTimer = setInterval(() => {
    const now = new Date();
    const dayKey = now.toISOString().slice(0, 10);
    if (dayKey !== lastDailyCheck) {
      lastDailyCheck = dayKey;
      try {
        runCheckExpiration();
      } catch {
        // non-blocking
      }
    }
    const isQuarterStart =
      now.getDate() === 1 &&
      [0, 3, 6, 9].includes(now.getMonth()) &&
      now.getHours() === 0 &&
      now.getMinutes() >= 5;
    if (isQuarterStart && dayKey !== lastQuarterlyCheck) {
      lastQuarterlyCheck = dayKey;
      try {
        runPublishQuarterlyWinner(getTrimestrePrev());
      } catch {
        // non-blocking
      }
    }
  }, 60 * 1000);
  if (typeof scheduleTimer.unref === 'function') {
    scheduleTimer.unref();
  }
}
