// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import crypto from 'node:crypto';
import type { Express } from 'express';
import {
  ADMIN_SUPPORT_PHONE,
  detectSuspectWords,
  expireOutdatedSubscriptions,
  generateNextMatricule,
  getDb,
  recordTraceability,
  sanitizePublicEspacePost,
  sanitizePublicMaterial,
  sanitizePublicProvider,
  saveDatabase,
} from './store.ts';
import type {
  ContactMessageRecord,
  ConversationMessage,
  ConversationThread,
  EspacePost,
  EspacePostType,
  ProblemRequest,
  ReportItem,
  WaitingDemand,
} from '../src/types.ts';
import { DRC_PROVINCES, PROBLEM_PHOTO_DEPARTMENTS } from '../src/data/kinshasaData.ts';
import {
  estimateDrivingMinutes,
  getCommuneCoords,
  getProviderCoords,
  haversineDistanceKm,
  normalizeKinshasaPhone,
} from '../src/lib/geo.ts';
import {
  type AuthenticatedRequest,
  autoPauseOnThreeReports,
  checkPublicActionRateLimit,
  escapeHtmlSafe,
  getClientIp,
  isSafeAttachmentDataUrl,
  isSafeRemoteMediaUrl,
  normalizeSearchStr,
  notifyAdminClientEvent,
  optionalAuth,
  requireAuth,
  sanitizeText,
} from './serverContext.ts';

export function registerChatRoutes(app: Express): void {
  // ========================
  // CONVERSATIONS SÉCURISÉES CLIENT <-> EXPERT / VENDEUR / ENTREPRISE
  // ========================
  app.get('/api/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const uid = req.authUser!.id;
    const list =
      req.authUser!.role === 'ADMIN'
        ? db.conversations
        : db.conversations.filter((c) => c.clientUserId === uid || c.partnerUserId === uid);
    const sorted = [...list].sort((a, b) => Date.parse(b.lastMessageAt) - Date.parse(a.lastMessageAt));
    res.json({ conversations: sorted });
  });

  app.post('/api/conversations', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const sender = db.users.find((u) => u.id === req.authUser!.id);
    if (!sender) {
      res.status(404).json({ error: 'Compte utilisateur introuvable.' });
      return;
    }

    const partnerProviderId = sanitizeText(req.body?.partnerProviderId, 60);
    const partnerUserIdInput = sanitizeText(req.body?.partnerUserId, 60);
    const provider = partnerProviderId ? db.providers.find((p) => p.id === partnerProviderId) : undefined;
    const partnerUser = provider
      ? db.users.find((u) => u.id === provider.userId)
      : db.users.find((u) => u.id === partnerUserIdInput);

    if (!provider && !partnerUser) {
      res.status(404).json({ error: 'Destinataire introuvable.' });
      return;
    }

    const partnerUid = partnerUser?.id || provider?.userId || partnerUserIdInput;
    if (partnerUid === sender.id) {
      res.status(400).json({ error: 'Impossible de démarrer une conversation avec vous-même.' });
      return;
    }

    const contextRaw = sanitizeText(req.body?.contextType, 20).toUpperCase();
    const contextType: ConversationThread['contextType'] =
      contextRaw === 'MARCHE' || contextRaw === 'VENDEUR' || contextRaw === 'ENTREPRISE' || contextRaw === 'EMPLOI'
        ? (contextRaw as ConversationThread['contextType'])
        : provider?.accountCategory || 'EXPERT';

    const subject =
      sanitizeText(req.body?.subject, 140) ||
      (provider ? `${provider.profession} — ${provider.name}` : 'Discussion NAYOpro');
    const initialMessage = sanitizeText(req.body?.initialMessage, 800);

    let conv = db.conversations.find(
      (c) =>
        (c.clientUserId === sender.id && c.partnerUserId === partnerUid) ||
        (c.clientUserId === partnerUid && c.partnerUserId === sender.id)
    );

    const nowIso = new Date().toISOString();
    if (!conv) {
      conv = {
        id: `conv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        clientUserId: sender.id,
        clientName: sender.name,
        clientMatricule: sender.matricule || 'NAYO-CL-0000',
        clientPhone: sender.phone,
        partnerUserId: partnerUid,
        partnerProviderId: provider?.id,
        partnerName: provider?.name || partnerUser?.name || 'Partenaire NAYOpro',
        partnerMatricule: provider?.matricule || partnerUser?.matricule || 'NAYO-EX-0000',
        partnerPhone: provider?.phone || partnerUser?.phone || '',
        partnerCategory: provider?.accountCategory || 'CLIENT',
        subject,
        contextType,
        messages: [],
        reported: false,
        reportCount: 0,
        hasSuspectWords: false,
        suspectKeywords: [],
        lastMessageAt: nowIso,
        createdAt: nowIso,
      };
      db.conversations.unshift(conv);
    }

    if (initialMessage) {
      const matched = detectSuspectWords(initialMessage);
      const msg: ConversationMessage = {
        id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        senderUserId: sender.id,
        senderName: sender.name,
        senderRole: sender.role,
        senderMatricule: sender.matricule || 'NAYO-CL-0000',
        text: initialMessage,
        suspectFlagged: matched.length > 0,
        matchedKeywords: matched,
        createdAt: nowIso,
      };
      conv.messages.push(msg);
      conv.lastMessageAt = nowIso;
      if (matched.length > 0) {
        conv.hasSuspectWords = true;
        conv.suspectKeywords = Array.from(new Set([...conv.suspectKeywords, ...matched]));
      }
    }

    saveDatabase();
    res.status(201).json({ conversation: conv });
  });

  app.post('/api/conversations/:id/messages', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const conv = db.conversations.find((c) => c.id === req.params.id);
    if (!conv) {
      res.status(404).json({ error: 'Conversation introuvable.' });
      return;
    }
    const sender = db.users.find((u) => u.id === req.authUser!.id);
    if (!sender) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (conv.clientUserId !== sender.id && conv.partnerUserId !== sender.id && sender.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès refusé à cette conversation.' });
      return;
    }

    const text = sanitizeText(req.body?.text, 800);
    if (!text) {
      res.status(400).json({ error: 'Veuillez écrire un message.' });
      return;
    }

    const matched = detectSuspectWords(text);
    const nowIso = new Date().toISOString();
    const msg: ConversationMessage = {
      id: `msg-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      senderUserId: sender.id,
      senderName: sender.name,
      senderRole: sender.role,
      senderMatricule: sender.matricule || 'NAYO-CL-0000',
      text,
      suspectFlagged: matched.length > 0,
      matchedKeywords: matched,
      createdAt: nowIso,
    };

    conv.messages.push(msg);
    conv.lastMessageAt = nowIso;
    if (matched.length > 0) {
      conv.hasSuspectWords = true;
      conv.suspectKeywords = Array.from(new Set([...conv.suspectKeywords, ...matched]));
    }
    saveDatabase();
    res.status(201).json({ conversation: conv, message: msg });
  });

  // ========================
  // ESPACE NAYO (RÉSEAU COMMUNAUTAIRE PRO)
  // ========================
  app.get('/api/espace', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const isAdmin = req.authUser?.role === 'ADMIN';
    const rawPosts = (db.espacePosts || [])
      .filter((p) => isAdmin || !p.hidden)
      .sort((a, b) => {
        if ((b.pinned ? 1 : 0) !== (a.pinned ? 1 : 0)) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        return Date.parse(b.createdAt) - Date.parse(a.createdAt);
      });
    res.json({ posts: isAdmin ? rawPosts : rawPosts.map(sanitizePublicEspacePost) });
  });

  app.post('/api/espace', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user || user.suspended) {
      res.status(user ? 403 : 404).json({ error: user ? 'Compte suspendu : publication bloquée.' : 'Compte introuvable.' });
      return;
    }
    const postRate = checkPublicActionRateLimit(`espace-post:${user.id}`, 5, 60 * 60 * 1000);
    if (!postRate.allowed) {
      res.setHeader('Retry-After', String(postRate.retryAfterSec));
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error: `Limite atteinte : max 5 publications par heure. Réessayez dans ${Math.ceil(postRate.retryAfterSec / 60)} min.`,
      });
      return;
    }
    const oneDayAgoMs = Date.now() - 24 * 60 * 60 * 1000;
    const userPosts = (db.espacePosts || []).filter((p) => p.authorUserId === user.id && !p.hidden);
    const postsLast24h = userPosts.filter((p) => (Date.parse(p.createdAt) || 0) >= oneDayAgoMs).length;
    if (user.role !== 'ADMIN' && postsLast24h >= 15) {
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error: 'Quota journalier atteint : maximum 15 publications Communauté par 24h.',
      });
      return;
    }
    if (user.role !== 'ADMIN' && userPosts.length >= 100) {
      res.status(403).json({
        code: 'QUOTA_EXCEEDED',
        error: 'Quota serveur atteint : maximum 100 publications actives par membre dans la Communauté.',
      });
      return;
    }
    const typeRaw = sanitizeText(req.body?.type, 20).toUpperCase();
    const type: EspacePostType = typeRaw === 'VENTE' || typeRaw === 'TRAVAIL' ? (typeRaw as EspacePostType) : 'DEMANDE';
    const title = sanitizeText(req.body?.title, 140);
    const description = sanitizeText(req.body?.description, 800);
    const province = sanitizeText(req.body?.province, 60) || user.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune || 'Gombe';
    const quartier = sanitizeText(req.body?.quartier, 80) || user.quartier || undefined;
    const rawPrice = Number(req.body?.priceCdf);
    const priceCdf = Number.isFinite(rawPrice) && rawPrice > 0 ? Math.round(rawPrice) : null;
    const quantityLabel = sanitizeText(req.body?.quantityLabel, 80) || undefined;
    const deliveryToday = Boolean(req.body?.deliveryToday);
    const photoDataUrl =
      isSafeRemoteMediaUrl(req.body?.photoDataUrl) || isSafeAttachmentDataUrl(req.body?.photoDataUrl);
    const videoUrl = isSafeRemoteMediaUrl(req.body?.videoUrl);

    if (!title || description.length < 5) {
      res.status(400).json({ error: 'Titre et description requis (min. 5 caractères).' });
      return;
    }

    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) : undefined;
    const roleLabel = provider?.accountCategory || (user.role === 'ADMIN' ? 'FONDATEUR' : 'CLIENT');
    const comments: EspacePost['comments'] = [];

    // Si c'est une DEMANDE, l'Assistant NAYO répond automatiquement dans la langue du site avec les meilleurs prestataires proches
    const reqLang = String(req.body?.lang || 'fr').trim().toLowerCase();
    const botLang: 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es' =
      reqLang === 'ln' || reqLang === 'en' || reqLang === 'sw' || reqLang === 'pt' || reqLang === 'es' ? reqLang : 'fr';
    const trBot = (fr: string, ln: string, en: string, sw: string, pt: string, es: string): string => {
      if (botLang === 'ln') return ln;
      if (botLang === 'en') return en;
      if (botLang === 'sw') return sw;
      if (botLang === 'pt') return pt;
      if (botLang === 'es') return es;
      return fr;
    };

    if (type === 'DEMANDE') {
      const textNorm = normalizeSearchStr(`${title} ${description}`);
      const origin = getCommuneCoords(commune, province);
      const matches = db.providers
        .filter((p) => p.subscriptionStatus === 'ACTIF')
        .map((p) => {
          const profNorm = normalizeSearchStr(`${p.profession} ${p.dispoMetier || ''} ${p.description}`);
          const kwHit = profNorm.split(/\s+/).some((w) => w.length >= 4 && textNorm.includes(w));
          const sameCommune = (p.currentCommune || p.commune).toLowerCase() === commune.toLowerCase();
          const dist = Math.round(haversineDistanceKm(origin, getProviderCoords(p)) * 10) / 10;
          return { p, kwHit, sameCommune, dist };
        })
        .filter((m) => m.kwHit || m.sameCommune)
        .sort((a, b) => (b.kwHit ? 2 : 0) + (b.p.dispoNow ? 1 : 0) - ((a.kwHit ? 2 : 0) + (a.p.dispoNow ? 1 : 0)) || a.dist - b.dist)
        .slice(0, 2);

      if (matches.length > 0) {
        const listStr = matches
          .map(
            (m) =>
              `${m.p.name} (${m.p.matricule || 'ACTIF'} · ${m.p.profession} ${trBot('à', 'na', 'in', 'katika', 'em', 'en')} ${m.p.currentCommune || m.p.commune}${m.p.dispoNow ? ` — ${trBot('DISPO MAINTENANT', 'AZALI SIKOYO', 'AVAILABLE NOW', 'ANAPATIKANA SASA', 'DISPONÍVEL AGORA', 'DISPONIBLE AHORA')}` : ''})`
          )
          .join(' | ');
        comments.push({
          id: `ec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          authorUserId: 'nayo-assistant',
          authorName: 'Assistant NAYO',
          authorMatricule: 'NAYO-BOT',
          text: trBot(
            `Suggestion 24/7 NAYOpro : ${listStr}. Cliquez sur un profil ou demandez un devis rapide !`,
            `Likanisi 24/7 NAYOpro : ${listStr}. Finika na profil moko to senga devis ya noki !`,
            `24/7 NAYOpro Suggestion: ${listStr}. Tap a profile or request a quick quote!`,
            `Pendekezo 24/7 NAYOpro: ${listStr}. Bofya wasifu au omba bei ya haraka!`,
            `Sugestão 24/7 NAYOpro: ${listStr}. Clique num perfil ou peça um orçamento rápido!`,
            `Sugerencia 24/7 NAYOpro: ${listStr}. Haz clic en un perfil o pide un presupuesto rápido!`
          ),
          isAssistant: true,
          createdAt: new Date().toISOString(),
        });
      }
    }

    const post: EspacePost = {
      id: `esp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      type,
      authorUserId: user.id,
      authorName: user.name,
      authorMatricule: user.matricule || 'NAYO-CL-0000',
      authorRole: roleLabel,
      authorPhone: user.phone,
      province,
      commune,
      quartier,
      title,
      description,
      priceCdf,
      quantityLabel,
      deliveryToday,
      photoDataUrl,
      videoUrl,
      likes: [],
      comments,
      pinned: false,
      hidden: false,
      reported: false,
      createdAt: new Date().toISOString(),
    };

    db.espacePosts.unshift(post);
    saveDatabase();
    res.status(201).json({ post: req.authUser?.role === 'ADMIN' ? post : sanitizePublicEspacePost(post) });
  });

  app.post('/api/espace/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const post = db.espacePosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Publication introuvable.' });
      return;
    }
    const uid = req.authUser!.id;
    const idx = post.likes.indexOf(uid);
    if (idx >= 0) post.likes.splice(idx, 1);
    else post.likes.push(uid);
    saveDatabase();
    res.json({ post: req.authUser?.role === 'ADMIN' ? post : sanitizePublicEspacePost(post) });
  });

  app.post('/api/espace/:id/comment', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const post = db.espacePosts.find((p) => p.id === req.params.id);
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!post || !user) {
      res.status(404).json({ error: 'Publication introuvable.' });
      return;
    }
    if (user.suspended) {
      res.status(403).json({ error: 'Compte suspendu : commentaire bloqué.' });
      return;
    }
    const cmtRate = checkPublicActionRateLimit(`espace-comment:${user.id}`, 15, 10 * 60 * 1000);
    if (!cmtRate.allowed) {
      res.setHeader('Retry-After', String(cmtRate.retryAfterSec));
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error: 'Trop de commentaires envoyés en peu de temps. Patientez quelques minutes.',
      });
      return;
    }
    if ((post.comments || []).length >= 200) {
      res.status(403).json({
        code: 'QUOTA_EXCEEDED',
        error: 'Limite atteinte : maximum 200 commentaires sur une même publication.',
      });
      return;
    }
    const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
    let userComments24h = 0;
    for (const ep of db.espacePosts || []) {
      for (const c of ep.comments || []) {
        if (c.authorUserId === user.id && (Date.parse(c.createdAt) || 0) >= dayAgo) {
          userComments24h += 1;
        }
      }
    }
    if (user.role !== 'ADMIN' && userComments24h >= 60) {
      res.status(429).json({
        code: 'QUOTA_EXCEEDED',
        error: 'Quota journalier atteint : maximum 60 commentaires Communauté par 24h.',
      });
      return;
    }
    const text = sanitizeText(req.body?.text, 400);
    if (!text) {
      res.status(400).json({ error: 'Commentaire vide.' });
      return;
    }
    post.comments.push({
      id: `ec-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorUserId: user.id,
      authorName: user.name,
      authorMatricule: user.matricule || 'NAYO-CL-0000',
      text,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.status(201).json({ post: req.authUser?.role === 'ADMIN' ? post : sanitizePublicEspacePost(post) });
  });

  app.post('/api/espace/:id/report', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const post = db.espacePosts.find((p) => p.id === req.params.id);
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!post || !user) {
      res.status(404).json({ error: 'Publication introuvable.' });
      return;
    }
    if (post.authorUserId === user.id) {
      res.status(400).json({ error: 'Vous ne pouvez pas signaler votre propre publication.' });
      return;
    }
    const alreadyReported = db.reports.some(
      (r) =>
        r.status === 'Ouvert' &&
        r.reporterUserId === user.id &&
        r.targetType === 'espace' &&
        r.targetId === post.id
    );
    if (alreadyReported) {
      res.status(409).json({ error: 'Vous avez déjà signalé cette publication.' });
      return;
    }
    const reason = sanitizeText(req.body?.reason, 300) || 'Publication suspecte ou inappropriée';
    post.reported = true;
    const report: ReportItem = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType: 'espace',
      targetId: post.id,
      providerId: '',
      providerName: post.authorName,
      reporterName: user.name,
      reporterUserId: user.id,
      reporterMatricule: user.matricule,
      reporterPhone: user.phone,
      reportedUserId: post.authorUserId,
      reportedUserName: post.authorName,
      reportedUserMatricule: post.authorMatricule,
      severity: 'normal',
      reason: `Espace NAYO (${post.title}) : ${reason}`,
      status: 'Ouvert',
      createdAt: new Date().toISOString(),
    };
    db.reports.unshift(report);
    const authorUser = db.users.find((u) => u.id === post.authorUserId);
    const authorProvider = authorUser?.providerId ? db.providers.find((p) => p.id === authorUser.providerId) : undefined;
    const autoPaused = autoPauseOnThreeReports(db, {
      targetType: 'espace',
      targetId: post.id,
      reportedUser: authorUser,
      provider: authorProvider,
      espacePost: post,
    });
    saveDatabase();
    res.status(201).json({ post: sanitizePublicEspacePost(post), report, autoPaused });
  });

  // DEMANDES PHOTO PROBLÈME CLIENT (1-3 photos + 1 phrase + 9 départements + commune + WhatsApp + Conditions)
  app.post('/api/problem-requests', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const probLimit = checkPublicActionRateLimit(`problem-req:${ip}`, 4, 60 * 60 * 1000);
    if (!probLimit.allowed) {
      res.setHeader('Retry-After', String(probLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de demandes photo envoyées. Patientez avant de réessayer.' });
      return;
    }
    const db = getDb();
    if (req.body?.conditionsAccepted !== true) {
      res.status(400).json({ error: "Veuillez accepter les Conditions NAYOpro avant d'envoyer votre demande." });
      return;
    }

    const photosRaw = Array.isArray(req.body?.photosDataUrls) ? req.body.photosDataUrls.slice(0, 3) : [];
    const photosDataUrls = photosRaw
      .map((p: unknown) => isSafeAttachmentDataUrl(p))
      .filter((v: string | undefined): v is string => Boolean(v));
    const description = sanitizeText(req.body?.description, 320);
    const departmentId = sanitizeText(req.body?.departmentId, 60);
    const commune = sanitizeText(req.body?.commune, 60);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const whatsapp = sanitizeText(req.body?.whatsapp, 40);
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const clientName = sanitizeText(req.body?.clientName, 80) || user?.name || 'Client NAYOpro';

    if (photosDataUrls.length < 1 || description.length < 4 || !departmentId || !commune || normalizeKinshasaPhone(whatsapp).length < 8) {
      res.status(400).json({
        error: 'Veuillez ajouter au moins 1 photo, une phrase expliquant le problème, le département, la commune et votre numéro WhatsApp.',
      });
      return;
    }

    const deptMatch =
      PROBLEM_PHOTO_DEPARTMENTS.find((d) => d.id === departmentId || d.deptId === departmentId) ||
      PROBLEM_PHOTO_DEPARTMENTS[0];
    const requestNumber = generateNextMatricule('DEM');
    const nowIso = new Date().toISOString();
    const item: ProblemRequest = {
      id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      requestNumber,
      clientUserId: user?.id,
      clientName,
      clientMatricule: user?.matricule,
      whatsapp,
      province,
      commune,
      departmentId: deptMatch.deptId,
      departmentLabel: deptMatch.labelFr,
      description,
      photosDataUrls,
      conditionsAccepted: true,
      status: 'NOUVEAU',
      createdAt: nowIso,
    };

    if (!Array.isArray(db.problemRequests)) db.problemRequests = [];
    db.problemRequests.unshift(item);

    recordTraceability({
      category: 'DEVIS',
      actorUserId: user?.id,
      actorName: clientName,
      actorMatricule: user?.matricule || requestNumber,
      actorPhone: whatsapp,
      province,
      commune,
      summary: `Photo Problème ${requestNumber} (${deptMatch.labelFr}) : ${description.slice(0, 120)}`,
      refCode: requestNumber,
    });
    const probNotif = notifyAdminClientEvent(db, {
      type: 'DEMANDE',
      title: `Nouvelle Photo Problème ${requestNumber}`,
      summary: `${deptMatch.labelFr} (${province} / ${commune}) — ${description.slice(0, 140)}`,
      clientName,
      clientPhone: whatsapp,
      commune,
      refCode: requestNumber,
      targetMenu: 'demandes-photo',
      emailSubject: `Nouvelle Photo Problème ${requestNumber} — ${deptMatch.labelFr} (${commune})`,
      emailHtml: `<p><strong>Demande ${escapeHtmlSafe(requestNumber)}</strong></p><p>Client : ${escapeHtmlSafe(clientName)} · WhatsApp : ${escapeHtmlSafe(whatsapp)}</p><p>Département : ${escapeHtmlSafe(deptMatch.labelFr)} · Commune : ${escapeHtmlSafe(commune)}</p><p>Problème : ${escapeHtmlSafe(description)}</p><p>Ouvrez l'espace Fondateur → Demandes / Photo Problème pour traiter.</p>`,
    });
    if (!saveDatabase()) {
      db.problemRequests = db.problemRequests.filter((p) => p.id !== item.id);
      if (Array.isArray(db.adminNotifications)) {
        db.adminNotifications = db.adminNotifications.filter((n) => n.id !== probNotif.id);
      }
      res.status(503).json({
        error: "La demande photo n'a pas pu être enregistrée sur le serveur. Aucune perte silencieuse : veuillez réessayer.",
      });
      return;
    }

    res.status(201).json({
      problemRequest: item,
      message: 'Demande reçue. NAYOpro te répond sur WhatsApp dans quelques minutes.',
    });
  });

  // MESSAGES CONTACT DIRECT CLIENTS (ENREGISTREMENT AUTOMATIQUE ADMIN + NOTIFICATIONS)
  app.post('/api/contact-messages', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const contactLimit = checkPublicActionRateLimit(`contact-msg:${ip}`, 10, 15 * 60 * 1000);
    if (!contactLimit.allowed) {
      res.setHeader('Retry-After', String(contactLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de messages envoyés. Patientez quelques minutes.' });
      return;
    }
    const db = getDb();
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const name = sanitizeText(req.body?.name, 100) || user?.name || '';
    const phone = sanitizeText(req.body?.phone, 40) || user?.phone || '';
    const email = sanitizeText(req.body?.email, 140) || user?.email || '';
    const commune = sanitizeText(req.body?.commune, 60) || user?.commune || 'Gombe';
    const subject = sanitizeText(req.body?.subject, 120) || 'Demande de renseignements';
    const message = sanitizeText(req.body?.message, 1200);

    if (name.trim().length < 2 || message.trim().length < 4) {
      res.status(400).json({ error: 'Veuillez indiquer votre nom et votre message (min. 4 caractères).' });
      return;
    }

    if (!Array.isArray(db.contactMessages)) db.contactMessages = [];
    const nextNum = db.contactMessages.length + 1;
    const messageNumber = `NAYO-CT-${String(nextNum).padStart(3, '0')}`;
    const record: ContactMessageRecord = {
      id: `ct-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      messageNumber,
      clientUserId: user?.id,
      name: name.trim(),
      phone: phone ? phone.trim() : undefined,
      email: email ? email.trim() : undefined,
      commune,
      subject,
      message: message.trim(),
      status: 'NOUVEAU',
      createdAt: new Date().toISOString(),
    };
    db.contactMessages.unshift(record);
    if (db.contactMessages.length > 500) {
      db.contactMessages = db.contactMessages.slice(0, 500);
    }

    recordTraceability({
      category: 'MESSAGE',
      actorUserId: user?.id,
      actorName: record.name,
      actorMatricule: user?.matricule || messageNumber,
      actorPhone: record.phone,
      commune,
      summary: `Contact ${messageNumber} (${subject}) : ${record.message.slice(0, 140)}`,
      refCode: messageNumber,
    });
    const ctNotif = notifyAdminClientEvent(db, {
      type: 'CONTACT',
      title: `Nouveau message Contact ${messageNumber} (${subject})`,
      summary: `${record.name} (${commune}) : ${record.message.slice(0, 160)}`,
      clientName: record.name,
      clientPhone: record.phone,
      commune,
      refCode: messageNumber,
      targetMenu: 'assistant',
    });
    if (!saveDatabase()) {
      db.contactMessages = db.contactMessages.filter((c) => c.id !== record.id);
      if (Array.isArray(db.adminNotifications)) {
        db.adminNotifications = db.adminNotifications.filter((n) => n.id !== ctNotif.id);
      }
      res.status(503).json({
        error: "Votre message n'a pas pu être enregistré sur le serveur. Aucune perte silencieuse : veuillez réessayer.",
      });
      return;
    }
    res.status(201).json({ contactMessage: record });
  });

  // ========================
  // ASSISTANT DU SERVICE CLIENT NAYO PRO 24/7 (FR / LN / EN / SW + DONNÉES RÉELLES)
  // ========================
  app.post('/api/assistant/query', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    expireOutdatedSubscriptions();
    const rawLang = String(req.body?.lang || 'fr').trim().toLowerCase();
    const lang: 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es' =
      rawLang === 'ln' || rawLang === 'en' || rawLang === 'sw' || rawLang === 'pt' || rawLang === 'es' ? rawLang : 'fr';
    const trMsg = (fr: string, ln: string, en: string, sw: string, pt?: string, es?: string): string => {
      if (lang === 'ln') return ln;
      if (lang === 'en') return en;
      if (lang === 'sw') return sw;
      if (lang === 'pt') return pt || en;
      if (lang === 'es') return es || en;
      return fr;
    };

    const message = sanitizeText(req.body?.message, 400);
    const userProvince = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const userCommune = sanitizeText(req.body?.commune, 60) || '';
    if (!message) {
      res.status(400).json({
        error: trMsg(
          'Écrivez votre question à NAYO PRO.',
          'Koma motuna na yo na NAYO PRO.',
          'Write your question to NAYO PRO.',
          'Andika swali lako kwa NAYO PRO.',
          'Escreva a sua pergunta à NAYO PRO.',
          'Escribe tu pregunta a NAYO PRO.'
        ),
      });
      return;
    }

    const founderWhatsapp = db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
    const norm = normalizeSearchStr(message);

    // Protection stricte & confidentialité (ADM, mots de passe, numéros de paiement, caisse, dossiers clients)
    const sensitiveTriggers = [
      'mot de passe',
      'password',
      'code secret',
      'code adm',
      'acces admin',
      'access admin',
      'admin access',
      'compte adm',
      'adm ',
      'numero secret',
      'secret number',
      'numero de paiement',
      'numeros de paiement',
      'payment number',
      'dossier client',
      'dossiers clients',
      'dossier des clients',
      'client dossier',
      'client file',
      'caisse',
      'pirat',
      'hack',
      'nywila',
      'siri',
    ];
    if (sensitiveTriggers.some((trig) => norm.includes(trig)) || norm === 'adm') {
      res.json({
        reply: trMsg(
          'Je ne peux pas donner ça, contacte la Secrétaire.',
          'Nakoki kopesa yango te, benga Secrétaire.',
          'I cannot share that information, please contact the Secretary.',
          'Siwezi kutoa taarifa hizo, tafadhali wasiliana na Katibu.',
          'Não posso partilhar essa informação, por favor contacte o Secretariado.',
          'No puedo compartir esa información, por favor contacte con la Secretaría.'
        ),
        detectedKeyword: 'SECURITY_BLOCKED',
        detectedCommune: userCommune,
        detectedProvince: userProvince,
        providers: [],
        materials: [],
        machinery: [],
        jobs: [],
        createdDemand: null,
        canContactFounder: false,
      });
      return;
    }

    const activeProviders = db.providers.filter((p) => p.subscriptionStatus === 'ACTIF');
    const activeDeptsCount = db.departments.filter((d) => d.active).length;
    const activeMachines = (db.machineryFleet || []).filter((m) => m.status === 'DISPO');
    const activePartners = (db.partners || []).filter((p) => p.active && (p.status || 'ACTIF') === 'ACTIF');

    // FAQ & Service Client multilingues (FR, LN, EN, SW)
    let faqReply = '';
    let detectedIntent = '';

    const isGreeting = /^(bonjour|bonsoir|salut|hello|hi|hey|mbote|habari|jambo|mambo)\b/.test(norm);
    const isPaymentOrInvoice =
      norm.includes('payer') ||
      norm.includes('paiement') ||
      norm.includes('abonnement') ||
      norm.includes('renouvel') ||
      norm.includes('facture') ||
      norm.includes('pay') ||
      norm.includes('subscription') ||
      norm.includes('renew') ||
      norm.includes('invoice') ||
      norm.includes('kofuta') ||
      norm.includes('malipo') ||
      norm.includes('ankara');

    if (isGreeting && norm.split(/\s+/).length <= 3) {
      detectedIntent = 'FAQ_GREETING';
      faqReply = trMsg(
        "Bienvenue chez l'Assistant du Service Client de NAYO PRO. Comment je peux t'aider ?",
        'Boyei malamu na Mosungi ya Service Client ya NAYO PRO. Ndenge nini nakoki kosalisa yo?',
        'Welcome to NAYO PRO Customer Service Assistant. How can I help you?',
        'Karibu kwa Msaidizi wa Huduma kwa Wateja wa NAYO PRO. Ninawezaje kukusaidia?',
        'Bem-vindo ao Assistente de Apoio ao Cliente da NAYO PRO. Como posso ajudar?',
        'Bienvenido al Asistente de Atención al Cliente de NAYO PRO. ¿Cómo puedo ayudarte?'
      );
    } else if (
      norm.includes('inscri') ||
      norm.includes('creer un compte') ||
      norm.includes('compte gratuit') ||
      norm.includes('sign up') ||
      norm.includes('register') ||
      norm.includes('create account') ||
      norm.includes('kokomisa') ||
      norm.includes('komikomisa') ||
      norm.includes('jisajili') ||
      norm.includes('usajili')
    ) {
      detectedIntent = 'FAQ_INSCRIPTION';
      faqReply = trMsg(
        `Avec plaisir ! L'inscription sur NAYO PRO prend 30 secondes : cliquez sur « S'INSCRIRE », saisissez votre nom, votre numéro WhatsApp, votre province/commune (et votre métier si vous êtes pro) ainsi qu'un code secret à 4 chiffres. Vous recevez aussitôt votre matricule officiel NAYO PRO !`,
        `Na esengo ! Komikomisa na NAYO PRO esalaka sekundɛ 30 : finika « KOMIKOMISA », koma kombo na yo, nimero na yo ya WhatsApp, province/commune na yo (mpe mosala na yo soki ozali pro) mpe code secret ya ba chiffres 4. Okozwa mbala moko matricule na yo ya NAYO PRO !`,
        `With pleasure! Signing up on NAYO PRO takes 30 seconds: click "SIGN UP", enter your name, WhatsApp number, province/commune (and your trade if you are a pro), plus a 4-digit secret code. You will immediately receive your official NAYO PRO ID!`,
        `Kwa furaha! Kujisajili kwenye NAYO PRO huchukua sekunde 30: bofya "JISAJILI", weka jina lako, nambari ya WhatsApp, mkoa/komini (na kazi yako kama ni mtaalamu), pamoja na namba ya siri ya tarakimu 4. Utapokea mara moja kitambulisho chako rasmi cha NAYO PRO!`,
        `Com prazer! O registo na NAYO PRO demora 30 segundos: clique em "REGISTAR-SE", insira o seu nome, número WhatsApp, província/comuna (e a sua profissão) e um código secreto de 4 dígitos. Receberá de imediato o seu número oficial NAYO PRO!`,
        `¡Con mucho gusto! Registrarse en NAYO PRO toma 30 segundos: haz clic en "REGISTRARSE", ingresa tu nombre, número de WhatsApp, provincia/comuna (y tu oficio) más un código secreto de 4 dígitos. ¡Recibirás tu matrícula oficial NAYO PRO al instante!`
      );
    } else if (isPaymentOrInvoice) {
      detectedIntent = 'FAQ_PAIEMENT';
      faqReply = trMsg(
        `Voici comment payer, renouveler ou récupérer votre facture sur NAYO PRO : ouvrez la page Abonnement ou Paiement, choisissez Mobile Money (M-Pesa, Airtel Money, Orange Money) ou Carte, suivez les étapes affichées à l'écran puis téléchargez votre facture officielle depuis « Mon Profil ». En cas de blocage, contactez la Secrétaire.`,
        `Tala ndenge ya kofuta, kobongisa abonnement to kozwa facture na yo na NAYO PRO : fungola lokasa Abonnement to Paiement, pona Mobile Money (M-Pesa, Airtel Money, Orange Money) to Carte, landa malako na écran mpe zwa facture na yo na « Profil na Ngai ». Soki mokakatano ezali, benga Secrétaire.`,
        `Here is how to pay, renew, or get your invoice on NAYO PRO: open the Subscription or Payment page, choose Mobile Money (M-Pesa, Airtel Money, Orange Money) or Card, follow the on-screen steps, and download your official invoice under "My Profile". If you need further help, please contact the Secretary.`,
        `Hivi ndivyo unavyoweza kulipa, kuhuisha usajili au kupata ankara yako kwenye NAYO PRO: fungua ukurasa wa Usajili au Malipo, chagua Mobile Money (M-Pesa, Airtel Money, Orange Money) au Kadi, fuata maelekezo kwenye skrini kisha pakua ankara yako rasmi kupitia "Wasifu Wangu". Ukiwa na tatizo, wasiliana na Katibu.`,
        `Veja como pagar, renovar ou obter a sua fatura na NAYO PRO: abra a página Subscrição ou Pagamento, escolha Mobile Money (M-Pesa, Airtel Money, Orange Money) ou Cartão, siga os passos no ecrã e descarregue a sua fatura oficial em "Meu Perfil". Se precisar de ajuda, contacte o Secretariado.`,
        `Así puedes pagar, renovar o descargar tu factura en NAYO PRO: abre la página Suscripción o Pago, elige Mobile Money (M-Pesa, Airtel Money, Orange Money) o Tarjeta, sigue los pasos en pantalla y descarga tu factura oficial en "Mi Perfil". Si tienes algún bloqueo, contacta con la Secretaría.`
      );
    } else if (
      norm.includes('comment trouver un expert') ||
      (norm.includes('trouver') && norm.includes('expert')) ||
      (norm.includes('find') && norm.includes('expert')) ||
      (norm.includes('kozwa') && norm.includes('expert')) ||
      (norm.includes('kupata') && norm.includes('mtaalamu'))
    ) {
      detectedIntent = 'FAQ_EXPERT';
      faqReply = trMsg(
        `Nous avons actuellement ${activeProviders.length} prestataire(s) actif(s) dans ${activeDeptsCount} départements. Tapez le métier recherché (ex: plombier, électricien, maçon) dans la barre de recherche ou envoyez une « Photo Problème » pour être mis en relation près de votre commune.`,
        `Tozali sikoyo na ba experts ${activeProviders.length} oyo bazali kosala na bitape ${activeDeptsCount}. Koma mosala oyo ozali koluka (ndakisa: plombier, électricien, maçon) to tinda « Photo ya Likambo » mpo okutana na expert pembeni na yo.`,
        `We currently have ${activeProviders.length} active professional(s) across ${activeDeptsCount} departments. Type the trade you need (e.g., plumber, electrician, mason) in the search bar or send a "Photo Problem" to get matched near your area.`,
        `Kwa sasa tuna wataalamu ${activeProviders.length} wanaofanya kazi katika idara ${activeDeptsCount}. Andika kazi unayotafuta (mfano: fundi bomba, umeme, mwashi) kwenye kisanduku cha utafutaji au tuma "Picha ya Tatizo" ili kuunganishwa karibu nawe.`,
        `Temos atualmente ${activeProviders.length} profissional(is) ativo(s) em ${activeDeptsCount} departamentos. Escreva a profissão pretendida na barra de pesquisa ou envie uma "Foto do Problema" para encontrar um especialista perto de si.`,
        `Actualmente tenemos ${activeProviders.length} profesional(es) activo(s) en ${activeDeptsCount} departamentos. Escribe el oficio que buscas en la barra de búsqueda o envía una "Foto Problema" para conectarte cerca de tu zona.`
      );
    } else if (
      norm.includes('comment vendre') ||
      (norm.includes('vendre') && (norm.includes('materi') || norm.includes('produit') || norm.includes('nayo'))) ||
      norm.includes('how to sell') ||
      (norm.includes('sell') && (norm.includes('product') || norm.includes('material') || norm.includes('nayo'))) ||
      norm.includes('koteka') ||
      norm.includes('ninauzaje') ||
      norm.includes('kuuza')
    ) {
      detectedIntent = 'FAQ_VENDRE';
      const minPlan = (db.siteSettings?.price1WeekCdf || 15000).toLocaleString(lang === 'en' ? 'en-US' : lang === 'pt' ? 'pt-PT' : lang === 'es' ? 'es-ES' : 'fr-FR');
      faqReply = trMsg(
        `Pour vendre vos matériaux ou services sur NAYO PRO, inscrivez-vous en choisissant le compte Vendeur / Fournisseur. Dès validation de votre abonnement (à partir de ${minPlan} CDF), vos produits et prix réels apparaissent dans le Marché (${db.materials.length} articles en ligne).`,
        `Mpo na koteka biloko to misala na yo na NAYO PRO, komikomisa lokola Vendeur / Fournisseur. Sima ya kofuta abonnement (kobanda ${minPlan} CDF), biloko na yo ekolakisa na Zando (${db.materials.length} biloko na ligne).`,
        `To sell your materials or services on NAYO PRO, sign up and select a Seller / Supplier account. Once your subscription is active (starting at ${minPlan} CDF), your products and prices appear in the Market (${db.materials.length} items online).`,
        `Ili kuuza vifaa au huduma zako kwenye NAYO PRO, jisajili kwa kuchagua akaunti ya Muuzaji / Msambazaji. Usajili wako ukikubaliwa (kuanzia ${minPlan} CDF), bidhaa na bei zako zitaonekana Sokoni (bidhaa ${db.materials.length} mtandaoni).`,
        `Para vender os seus materiais ou serviços na NAYO PRO, registe-se como Vendedor / Fornecedor. Após a ativação (a partir de ${minPlan} CDF), os seus produtos aparecem no Mercado (${db.materials.length} artigos online).`,
        `Para vender tus materiales o servicios en NAYO PRO, regístrate como Vendedor / Proveedor. Tras validar tu suscripción (desde ${minPlan} CDF), tus productos aparecerán en el Mercado (${db.materials.length} artículos en línea).`
      );
    } else if (
      (norm.includes('louer') || norm.includes('rent') || norm.includes('kofutela') || norm.includes('kukodi') || norm.includes('alugar') || norm.includes('alquilar')) &&
      (norm.includes('engin') || norm.includes('grue') || norm.includes('camion') || norm.includes('beton') || norm.includes('tracteur') || norm.includes('machin') || norm.includes('equipment') || norm.includes('mtambo'))
    ) {
      detectedIntent = 'FAQ_ENGIN';
      const fleetSummary =
        activeMachines.length > 0
          ? activeMachines
              .map((m) => `${m.name} (${m.pricePerDayCdf.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR')} CDF/${trMsg('jour', 'mokolo', 'day', 'siku', 'dia', 'día')} · ${m.commune})`)
              .join(' · ')
          : trMsg(
              'Tous nos engins sont actuellement en mission ou en maintenance.',
              'Ba engins nyonso ezali sikoyo na mosala to na bobongisi.',
              'All our machinery is currently out on assignment or under maintenance.',
              'Mitambo yetu yote kwa sasa iko kazini au kwenye matengenezo.',
              'Todas as nossas máquinas estão atualmente em serviço ou manutenção.',
              'Toda nuestra maquinaria está actualmente en servicio o mantenimiento.'
            );
      faqReply = trMsg(
        `Flotte Location Engins NAYO PRO (${activeMachines.length} engin(s) DISPO) : ${fleetSummary}. Rendez-vous dans l'onglet Marché pour réserver vos dates.`,
        `Ba Engins ya kofutela na NAYO PRO (${activeMachines.length} DISPO) : ${fleetSummary}. Kende na Zando mpo na kobomba mikolo na yo.`,
        `NAYO PRO Machinery Rental Fleet (${activeMachines.length} AVAILABLE): ${fleetSummary}. Visit the Market tab to book your dates.`,
        `Mitambo ya Kukodi ya NAYO PRO (${activeMachines.length} INAPATIKANA): ${fleetSummary}. Tembelea sehemu ya Soko ili kuweka nafasi.`,
        `Frota de Aluguer de Máquinas NAYO PRO (${activeMachines.length} DISPONÍVEL): ${fleetSummary}. Visite o separador Mercado para reservar.`,
        `Flota de Alquiler de Maquinaria NAYO PRO (${activeMachines.length} DISPONIBLE): ${fleetSummary}. Visita la pestaña Mercado para reservar tus fechas.`
      );
    } else if (
      norm.includes('devenir partenaire') ||
      (norm.includes('partenaire') && norm.includes('comment')) ||
      norm.includes('become a partner') ||
      (norm.includes('partner') && norm.includes('how')) ||
      norm.includes('kokoma partenaire') ||
      norm.includes('mshirika')
    ) {
      detectedIntent = 'FAQ_PARTENAIRE';
      const ptnNames = activePartners.map((p) => p.name).join(', ');
      faqReply = trMsg(
        `NAYO PRO collabore avec des partenaires officiels${ptnNames ? ` (${ptnNames})` : ''}. Pour afficher votre entreprise dans la bande Partenaires de Confiance, contactez notre équipe Service Client sur WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO esalaka na baninga ya solo${ptnNames ? ` (${ptnNames})` : ''}. Mpo na kolakisa entreprise na yo na bannière ya Baninga, solola na biso na WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO works with official partners${ptnNames ? ` (${ptnNames})` : ''}. To feature your company in our Trusted Partners banner, please contact our Customer Service team on WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO inashirikiana na washirika rasmi${ptnNames ? ` (${ptnNames})` : ''}. Ili kuonyesha kampuni yako kwenye bango la Washirika Wanaoaminika, wasiliana na Huduma kwa Wateja kwenye WhatsApp (${founderWhatsapp}).`,
        `A NAYO PRO colabora com parceiros oficiais${ptnNames ? ` (${ptnNames})` : ''}. Para destacar a sua empresa, contacte a nossa equipa no WhatsApp (${founderWhatsapp}).`,
        `NAYO PRO colabora con socios oficiales${ptnNames ? ` (${ptnNames})` : ''}. Para destacar tu empresa, contacta con nuestro equipo en WhatsApp (${founderWhatsapp}).`
      );
    }

    if (faqReply) {
      db.assistantMetrics.totalConversations += 1;
      db.assistantMetrics.helpedCount += 1;
      db.assistantMetrics.lastUsedAt = new Date().toISOString();
      saveDatabase();
      res.json({
        reply: faqReply,
        detectedKeyword: detectedIntent,
        detectedCommune: userCommune,
        detectedProvince: userProvince,
        providers: detectedIntent === 'FAQ_EXPERT' ? activeProviders.slice(0, 3).map((p) => ({ provider: sanitizePublicProvider(p), distanceKm: 2, etaMinutes: 10 })) : [],
        machinery: detectedIntent === 'FAQ_ENGIN' ? activeMachines : [],
        jobs: [],
        createdDemand: null,
        founderWhatsapp,
        canContactFounder: true,
      });
      return;
    }

    // Détection Lingala + Français + Anglais + Swahili
    const multilingualSynonyms: Array<[string[], string]> = [
      [['mai', 'robinet', 'tuyau', 'fuite', 'plomb', 'water', 'pipe', 'leak', 'bomba', 'maji'], 'plombier'],
      [['courant', 'moto ya courant', 'lumiere', 'snel', 'cable', 'electr', 'power', 'wiring', 'umeme'], 'electricien'],
      [['solaire', 'panneau', 'batterie', 'onduleur', 'solar', 'panel', 'inverter', 'jua'], 'solaire'],
      [['zelu', 'sable', 'simiti', 'ciment', 'briques', 'caillasse', 'fer', 'toles', 'materiaux', 'sand', 'cement', 'rebar', 'steel', 'paint', 'saruji', 'mchanga'], 'materiaux'],
      [['ndako', 'macon', 'carrelage', 'peinture', 'mur', 'construct', 'mason', 'builder', 'bricklayer', 'tiling', 'mwashi', 'ujenzi'], 'macon'],
      [['froid', 'frigo', 'clim', 'split', 'climatiseur', 'fridge', 'aircon', 'ac repair', 'hvac', 'jokofu'], 'frigoriste'],
      [['mutuka', 'voiture', 'garage', 'mecanic', 'moto', 'car', 'mechanic', 'auto', 'gari'], 'mecanicien'],
      [['grue', 'betonniere', 'benne', 'tracteur', 'groupe electrogene', 'engin', 'crane', 'tractor', 'generator', 'machinery', 'kreni', 'mtambo'], 'engin'],
      [['mosala', 'emploi', 'stage', 'travail', 'cv', 'job', 'internship', 'work', 'career', 'kazi', 'ajira'], 'emploi'],
    ];

    let detectedKeyword = '';
    for (const [triggers, mapped] of multilingualSynonyms) {
      if (triggers.some((t) => norm.includes(t))) {
        detectedKeyword = mapped;
        break;
      }
    }

    // Détection commune/ville mentionnée dans le message
    let detectedCommune = userCommune;
    const allKnownCities = [
      'Gombe', 'Limete', 'Bandal', 'Lemba', 'Ngaliema', 'Kintambo', 'Matete', 'Masina', 'Ndjili', 'Lingwala', 'Barumbu', 'Kasa-Vubu', 'Ngiri-Ngiri', 'Mont Ngafula',
      'Lubumbashi', 'Goma', 'Bukavu', 'Matadi', 'Kisangani', 'Kolwezi', 'Kananga', 'Mbuji-Mayi',
    ];
    for (const c of allKnownCities) {
      if (norm.includes(normalizeSearchStr(c))) {
        detectedCommune = c;
        break;
      }
    }

    let detectedProvince = userProvince;
    for (const prov of DRC_PROVINCES) {
      if (norm.includes(normalizeSearchStr(prov))) {
        detectedProvince = prov;
        break;
      }
    }

    const origin = getCommuneCoords(detectedCommune || undefined, detectedProvince);
    const isJobQuery = detectedKeyword === 'emploi';
    const isMaterialQuery = detectedKeyword === 'materiaux';
    const isMachineryQuery = detectedKeyword === 'engin';

    const queryTokens = norm.split(/\s+/).filter((t) => t.length >= 3);
    const matchedProviders = activeProviders
      .map((p) => {
        const hay = normalizeSearchStr(`${p.name} ${p.profession} ${p.dispoMetier || ''} ${p.description} ${(p.productsSummary || []).join(' ')}`);
        const kwScore = detectedKeyword
          ? (hay.includes(detectedKeyword) ? 5 : 0)
          : queryTokens.filter((t) => hay.includes(t)).length * 2;
        const typeBoost = isMaterialQuery && p.accountCategory === 'VENDEUR' ? 3 : 0;
        const commBoost = detectedCommune && (p.currentCommune || p.commune).toLowerCase() === detectedCommune.toLowerCase() ? 3 : 0;
        const dispoBoost = p.dispoNow ? 2 : 0;
        const dist = Math.round(haversineDistanceKm(origin, getProviderCoords(p)) * 10) / 10;
        return {
          provider: sanitizePublicProvider(p),
          score: kwScore + typeBoost + commBoost + dispoBoost,
          distanceKm: dist,
          etaMinutes: estimateDrivingMinutes(dist),
        };
      })
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || a.distanceKm - b.distanceKm)
      .slice(0, 4);

    const matchingMaterials = isMaterialQuery || queryTokens.length > 0
      ? db.materials
          .filter((m) => {
            const mHay = normalizeSearchStr(`${m.name} ${m.category} ${m.supplier}`);
            return isMaterialQuery ? true : queryTokens.some((t) => mHay.includes(t));
          })
          .slice(0, 3)
          .map(sanitizePublicMaterial)
      : [];

    const matchingMachinery = isMachineryQuery
      ? activeMachines.slice(0, 4)
      : activeMachines.filter((m) => {
          const mHay = normalizeSearchStr(`${m.name} ${m.category}`);
          return queryTokens.some((t) => mHay.includes(t));
        });

    const matchingJobs = isJobQuery
      ? db.jobs.filter((j) => j.status === 'VALIDÉE').slice(0, 3)
      : [];

    db.assistantMetrics.totalConversations += 1;
    const foundSomething =
      matchedProviders.length > 0 || matchingJobs.length > 0 || matchingMaterials.length > 0 || matchingMachinery.length > 0;

    if (foundSomething) {
      db.assistantMetrics.helpedCount += 1;
    } else {
      const missingLabel = (detectedKeyword || message.slice(0, 60)).trim();
      if (missingLabel.length >= 3) {
        if (!Array.isArray(db.assistantMetrics.missingServiceRequests)) {
          db.assistantMetrics.missingServiceRequests = [];
        }
        const existingMissing = db.assistantMetrics.missingServiceRequests.find(
          (m) => m.label.toLowerCase() === missingLabel.toLowerCase()
        );
        const nowIso = new Date().toISOString();
        if (existingMissing) {
          existingMissing.count += 1;
          existingMissing.lastCommune = detectedCommune || 'Gombe';
          existingMissing.lastRequestedAt = nowIso;
        } else {
          db.assistantMetrics.missingServiceRequests.unshift({
            id: `ms-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
            label: missingLabel,
            count: 1,
            lastCommune: detectedCommune || 'Gombe',
            lastRequestedAt: nowIso,
            addedToCatalog: false,
          });
        }
      }
    }
    db.assistantMetrics.lastUsedAt = new Date().toISOString();

    const savePending = Boolean(req.body?.savePendingDemand);
    let createdDemand: WaitingDemand | null = null;
    if (savePending) {
      const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
      createdDemand = {
        id: `dem-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user?.id,
        userName: sanitizeText(req.body?.userName, 80) || user?.name || 'Visiteur Assistant',
        userMatricule: user?.matricule,
        userPhone: sanitizeText(req.body?.userPhone, 40) || user?.phone || '',
        query: message,
        service: detectedKeyword || message.slice(0, 60),
        province: detectedProvince,
        commune: detectedCommune || 'Gombe',
        urgent: norm.includes('urgent') || norm.includes('noki') || norm.includes('aujourd') || norm.includes('haraka'),
        status: 'En attente',
        createdAt: new Date().toISOString(),
      };
      db.waitingDemands.unshift(createdDemand);
      db.assistantMetrics.pendingDemandsCreated += 1;
    }
    saveDatabase();

    const numLocale = lang === 'en' ? 'en-US' : lang === 'pt' ? 'pt-PT' : lang === 'es' ? 'es-ES' : 'fr-FR';
    let reply = '';
    if (isJobQuery && matchingJobs.length > 0) {
      const jobsSummary = matchingJobs.map((j) => `${j.title} (${j.commune})`).join(', ');
      reply = trMsg(
        `Avec plaisir ! Voici ${matchingJobs.length} offre(s) Emploi & Stage validée(s) sur NAYO PRO : ${jobsSummary}.`,
        `Na esengo ! Tala ba offres ${matchingJobs.length} ya Mosala & Stage oyo endimami na NAYO PRO : ${jobsSummary}.`,
        `Certainly! Here are ${matchingJobs.length} verified Job & Internship offer(s) on NAYO PRO: ${jobsSummary}.`,
        `Hakika! Hizi hapa nafasi ${matchingJobs.length} za Kazi na Mafunzo zilizothibitishwa kwenye NAYO PRO: ${jobsSummary}.`,
        `Com certeza! Aqui estão ${matchingJobs.length} oferta(s) de Emprego e Estágio verificadas na NAYO PRO: ${jobsSummary}.`,
        `¡Por supuesto! Aquí tienes ${matchingJobs.length} oferta(s) de Empleo y Prácticas validadas en NAYO PRO: ${jobsSummary}.`
      );
    } else if (matchingMachinery.length > 0) {
      const machSummary = matchingMachinery
        .map((m) => `${m.name} (${m.pricePerDayCdf.toLocaleString(numLocale)} CDF/${trMsg('j', 'mk', 'day', 'siku', 'dia', 'día')})`)
        .join(', ');
      reply = trMsg(
        `Voici ${matchingMachinery.length} engin(s) disponible(s) actuellement sur NAYO PRO : ${machSummary}.`,
        `Tala ba engins ${matchingMachinery.length} oyo ezali sikoyo na NAYO PRO : ${machSummary}.`,
        `Here are ${matchingMachinery.length} machine(s) currently available on NAYO PRO: ${machSummary}.`,
        `Hii hapa mitambo ${matchingMachinery.length} inayopatikana sasa kwenye NAYO PRO: ${machSummary}.`,
        `Aqui estão ${matchingMachinery.length} máquina(s) disponíveis atualmente na NAYO PRO: ${machSummary}.`,
        `Aquí tienes ${matchingMachinery.length} máquina(s) disponibles actualmente en NAYO PRO: ${machSummary}.`
      );
    } else if (matchedProviders.length > 0) {
      const top = matchedProviders[0];
      reply = trMsg(
        `J'ai trouvé ${matchedProviders.length} expert(s) actif(s)${detectedCommune ? ` vers ${detectedCommune}` : ''} : par ex. ${top.provider.name} (${top.provider.profession}, à ~${top.distanceKm} km${top.provider.dispoNow ? ' — DISPO MAINTENANT' : ''}).`,
        `Nazwi ba experts ${matchedProviders.length} oyo bazali kosala${detectedCommune ? ` na ${detectedCommune}` : ''} : ndakisa ${top.provider.name} (${top.provider.profession}, na ~${top.distanceKm} km${top.provider.dispoNow ? ' — AZALI SIKOYO' : ''}).`,
        `I found ${matchedProviders.length} active expert(s)${detectedCommune ? ` near ${detectedCommune}` : ''}: e.g., ${top.provider.name} (${top.provider.profession}, ~${top.distanceKm} km away${top.provider.dispoNow ? ' — AVAILABLE NOW' : ''}).`,
        `Nimepata wataalamu ${matchedProviders.length} wanaopatikana${detectedCommune ? ` karibu na ${detectedCommune}` : ''}: mfano ${top.provider.name} (${top.provider.profession}, umbali ~${top.distanceKm} km${top.provider.dispoNow ? ' — ANAPATIKANA SASA' : ''}).`,
        `Encontrei ${matchedProviders.length} especialista(s) ativo(s)${detectedCommune ? ` perto de ${detectedCommune}` : ''}: ex., ${top.provider.name} (${top.provider.profession}, a ~${top.distanceKm} km${top.provider.dispoNow ? ' — DISPONÍVEL AGORA' : ''}).`,
        `Encontré ${matchedProviders.length} especialista(s) activo(s)${detectedCommune ? ` cerca de ${detectedCommune}` : ''}: por ej., ${top.provider.name} (${top.provider.profession}, a ~${top.distanceKm} km${top.provider.dispoNow ? ' — DISPONIBLE AHORA' : ''}).`
      );
    } else if (matchingMaterials.length > 0) {
      const matsSummary = matchingMaterials
        .map((m) => `${m.name} (${m.priceCdf.toLocaleString(numLocale)} CDF / ${m.unit})`)
        .join(', ');
      reply = trMsg(
        `Voici ${matchingMaterials.length} matériau(x) disponible(s) dans le Marché NAYO PRO : ${matsSummary}.`,
        `Tala biloko ${matchingMaterials.length} oyo ezali na Zando NAYO PRO : ${matsSummary}.`,
        `Here are ${matchingMaterials.length} item(s) available in the NAYO PRO Market: ${matsSummary}.`,
        `Hivi hapa vifaa ${matchingMaterials.length} vinavyopatikana kwenye Soko la NAYO PRO: ${matsSummary}.`,
        `Aqui estão ${matchingMaterials.length} material(is) disponíveis no Mercado NAYO PRO: ${matsSummary}.`,
        `Aquí tienes ${matchingMaterials.length} material(es) disponibles en el Mercado NAYO PRO: ${matsSummary}.`
      );
    } else {
      reply = trMsg(
        `Merci pour votre message. Je n'ai pas trouvé de résultat exact dans le catalogue pour « ${message} ». Vous pouvez laisser votre demande ou contacter notre Service Client sur WhatsApp pour une aide immédiate 24h/24.`,
        `Matondi mpo na sango na yo. Namoni eloko ya sikisiki te mpo na « ${message} ». Okoki kotika senga na yo to kosolola na Service Client na biso na WhatsApp 24h/24.`,
        `Thank you for reaching out. I could not find an exact match in our catalog for "${message}". You can leave your request below or contact our 24/7 Customer Service on WhatsApp for immediate assistance.`,
        `Asante kwa ujumbe wako. Sikupata matokeo halisi kwa "${message}". Unaweza kuacha ombi lako hapa chini au kuwasiliana na Huduma kwa Wateja kwenye WhatsApp kwa msaada wa haraka 24/7.`,
        `Obrigado pela sua mensagem. Não encontrei um resultado exato no catálogo para "${message}". Pode deixar o seu pedido abaixo ou contactar o nosso Apoio ao Cliente no WhatsApp 24h/24.`,
        `Gracias por tu mensaje. No encontré un resultado exacto en el catálogo para "${message}". Puedes dejar tu solicitud abajo o contactar con Atención al Cliente en WhatsApp 24h/24.`
      );
    }

    res.json({
      reply,
      detectedKeyword,
      detectedCommune,
      detectedProvince,
      providers: matchedProviders,
      materials: matchingMaterials,
      machinery: matchingMachinery,
      jobs: matchingJobs,
      createdDemand,
      founderWhatsapp,
      canContactFounder: true,
      unknownFallback: !foundSomething,
    });
  });
}
