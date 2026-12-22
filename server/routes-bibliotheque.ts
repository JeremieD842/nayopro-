// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md
import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { getDb, saveDatabase } from './store.ts';

export function registerBibliothequeRoutes(app: Express): void {
  // 1. Liste publique des livres validés (STATUT === 'APPROVED')
  app.get('/api/bibliotheque/books', (req: Request, res: Response) => {
    try {
      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      const approved = db.bibliothequeLivres.filter((b) => b.status === 'APPROVED');
      res.json(approved);
    } catch (err) {
      console.error('Erreur GET /api/bibliotheque/books:', err);
      res.status(500).json({ error: 'Erreur chargement bibliothèque.' });
    }
  });

  // 2. Dépôt de livre par un auteur (avec prix CDF/USD, département, sous-service, signature manuscrite)
  app.post('/api/bibliotheque/books', (req: Request, res: Response) => {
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

      const db = getDb();
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];
      if (!db.bibliothequeAuteurs) db.bibliothequeAuteurs = [];

      const nowIso = new Date().toISOString();
      const uniqueRef = `BIB-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const nowObj = new Date();
      const dateStr = nowObj.toISOString().split('T')[0];
      const timeStr = nowObj.toTimeString().split(' ')[0];

      const newBook = {
        id: `book-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        title: String(title).trim(),
        subtitle: subtitle ? String(subtitle).trim() : '',
        authorName: String(authorName).trim(),
        publisher: publisher ? String(publisher).trim() : '',
        coverUrl: coverUrl ? String(coverUrl).trim() : '',
        summary: String(summary).trim(),
        language: String(language).trim(),
        category: String(category).trim(),
        departmentId: departmentId ? String(departmentId).trim() : 'general',
        subServiceId: subServiceId ? String(subServiceId).trim() : 'general',
        priceCdf: Number(priceCdf) || 0,
        priceUsd: Number(priceUsd) || 0,
        publicationDate: publicationDate ? String(publicationDate).trim() : dateStr,
        keywords: Array.isArray(keywords) ? keywords : [],
        rightsDeclaration: Boolean(rightsDeclaration),
        handwrittenSignatureData: String(handwrittenSignatureData),
        signatureMeta: {
          date: dateStr,
          time: timeStr,
          versionDeclaration: 'V2.0-NAYOPRO-BIB',
          uniqueReference: uniqueRef,
        },
        authorEmail: authorEmail ? String(authorEmail).trim() : '',
        authorPhone: authorPhone ? String(authorPhone).trim() : '',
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
  app.get('/api/admin/bibliotheque/pending', (req: Request, res: Response) => {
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
  app.post('/api/admin/bibliotheque/validate', (req: Request, res: Response) => {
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

  // 5. Achat de livre / Ajout à Mes Livres (CDF / USD)
  app.post('/api/bibliotheque/buy', (req: Request, res: Response) => {
    try {
      const { bookId, userEmail, currency, amount } = req.body || {};
      if (!bookId || !userEmail) {
        res.status(400).json({ error: 'Paramètres d’achat incomplets.' });
        return;
      }

      const db = getDb();
      if (!db.bibliothequeAchats) db.bibliothequeAchats = [];
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];

      const book = db.bibliothequeLivres.find((b) => b.id === bookId);
      if (!book) {
        res.status(404).json({ error: 'Ouvrage introuvable.' });
        return;
      }

      const purchaseRecord = {
        id: `purch-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
        bookId,
        userEmail: String(userEmail).trim(),
        currency: currency || 'USD',
        amount: Number(amount) || book.priceUsd || 0,
        purchasedAt: new Date().toISOString(),
      };

      db.bibliothequeAchats.unshift(purchaseRecord);
      saveDatabase(db);

      res.json({ ok: true, message: 'Ouvrage acquis et ajouté à votre bibliothèque personnelle.', purchaseId: purchaseRecord.id });
    } catch (err) {
      console.error('Erreur POST /api/bibliotheque/buy:', err);
      res.status(500).json({ error: 'Erreur lors du traitement de l’achat.' });
    }
  });

  // 6. Mes Livres (Ouvrages achetés par l'utilisateur ou déposés)
  app.get('/api/bibliotheque/my-books', (req: Request, res: Response) => {
    try {
      const email = req.query.email ? String(req.query.email).trim() : '';
      const db = getDb();
      if (!db.bibliothequeAchats) db.bibliothequeAchats = [];
      if (!db.bibliothequeLivres) db.bibliothequeLivres = [];

      const userPurchases = db.bibliothequeAchats.filter((p) => p.userEmail.toLowerCase() === email.toLowerCase());
      const purchasedBookIds = userPurchases.map((p) => p.bookId);

      const myBooks = db.bibliothequeLivres.filter((b) => purchasedBookIds.includes(b.id) || (email && b.authorEmail.toLowerCase() === email.toLowerCase()));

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
      const recommended = approved.filter((b) => !currentCategory || b.category === currentCategory || (userInterests && b.summary.toLowerCase().includes(String(userInterests).toLowerCase()))).slice(0, 5);

      res.json({
        recommendations: recommended,
        aiInsight: 'Recommandations ciblées selon vos lectures et les départements Nayo Pro.',
      });
    } catch (err) {
      console.error('Erreur IA Recommandations:', err);
      res.status(500).json({ error: 'Erreur IA.' });
    }
  });
}
