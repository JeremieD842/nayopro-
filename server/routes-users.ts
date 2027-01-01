// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';
import { BOSS_EMAIL, BOSS_UID, isBossEmail, isSamePhoneNumber, normalizeBossEmail } from '../shared/boss.ts';
import { classifyPhoneForAudit, maskPhoneForDisplay, normalizeLoginIdentifierPhone, validateStrictPhone } from '../shared/phoneValidation.ts';
import { inferContinentFromCountry, shouldShowBillboardAdForZone } from '../src/lib/geoZone.ts';
import { BRAND_INFO } from '../src/data/kinshasaData.ts';
import { extractCdfFromLabel, normalizePhoneDigits, resolveSubscriptionConfig } from '../src/lib/currencyMath.ts';
import { isRegistrationRoleAllowed } from '../shared/r32Settings.ts';
import { resolveAuthoritativeR32Bundle } from './r32SettingsFirestore.ts';
import {
  estimateDrivingMinutes,
  getCommuneCoords,
  getNeighboringCommunes,
  getProviderCoords,
  haversineDistanceKm,
  normalizeKinshasaPhone,
} from '../src/lib/geo.ts';
import {
  ADMIN_SUPPORT_PHONE,
  addAdminLog,
  allocateUniqueMatriculeOnline,
  encryptSecretCode,
  ensureAdminAccount,
  expireOutdatedSubscriptions,
  findExistingLinkedProviderForClient,
  generateNextMatricule,
  getDb,
  getEffectiveFounderEmail,
  getEffectiveFounderPhone,
  hashPassword,
  recordTraceability,
  resolveBillboardAds,
  sanitizePublicEspacePost,
  sanitizePublicMaterial,
  sanitizePublicProvider,
  sanitizeUser,
  saveDatabase,
  syncLinkedClientExpertRecords,
  timingSafeEqualSecret,
  verifyPassword,
  type MatriculePrefix,
  type StoredUser,
} from './store.ts';
import type {
  AccountCategory,
  BillboardAd,
  CountryRestrictionStatus,
  DocumentAuthenticityResult,
  ExpertProfile,
  IdentityDocumentType,
  IdentityVerificationRecord,
  PartnerStatus,
  RegistrationDraft,
  UserRole,
} from '../src/types.ts';
import {
  type AuthenticatedRequest,
  ADMIN_IP_BAN_24H_MS,
  ADMIN_IP_BAN_5_FAILURES,
  ADMIN_LOCKOUT_30M_FAILURES,
  ADMIN_LOCKOUT_30M_MS,
  ADMIN_LOGIN_MIN_DELAY_MS,
  AI_PHOTO_REJECT_MESSAGE,
  BOSS_2FA_MAX_ATTEMPTS,
  BOSS_2FA_TTL_MS,
  CODE_LOCKOUT_MS,
  CODE_MAX_FAILURES,
  IS_SERVERLESS_RUNTIME,
  VALID_ID_DOC_TYPES,
  adminSessionActivity,
  bossEmailUnlockTokens,
  bossPending2faChallenges,
  bossPendingForgotChallenges,
  buildCountryRestrictionPayload,
  checkAuthRateLimit,
  checkPublicActionRateLimit,
  clearAuthFailures,
  clearCodeLoginFailuresForUser,
  clientPreviewSandboxes,
  codeLoginFailures,
  computeUaHash,
  createAndSendBoss2faChallenge,
  detectCountryFromRequest,
  detectCountryHeaderSync,
  dispatchBoss2faCode,
  emitBossRealtimeAlert,
  formatDeviceLabel,
  generate6DigitOtp,
  getClientFingerprint,
  getClientIp,
  getUserSessionVersion,
  hashOtpCode,
  inferDepartmentId,
  invalidateUserSessions,
  isBossAccountMatch,
  isBossWhitelistedIp,
  isAttachmentOverSizeLimit,
  isPhoneBlocked,
  isSafeAttachmentDataUrl,
  isSafeRemoteMediaUrl,
  isStrongAdminPassword,
  lookupFirestoreUserForLogin,
  maskEmailAddress,
  matchesUserMatricule,
  normalizeBoss2faChannel,
  normalizeCodeLoginId,
  normalizeFounderPhone,
  normalizeRecoveryAnswer,
  normalizeSearchStr,
  notifyAdminClientEvent,
  optionalAuth,
  planetaryBlockedIps,
  pruneAndGetAdminIpSecurity,
  pruneExpiredBoss2faChallenges,
  recordAuthFailure,
  recordPlanetaryAttack,
  requireAuth,
  requireRole,
  resolveIpGeoLocation,
  sanitizeText,
  signSessionToken,
  sleepMs,
  checkAuthLookupPhoneOwner,
  commitDurableRegistrationToFirestore,
  readServerFirebaseConfig,
  replaceUserPhAuthLookup,
  syncAuthLookupForUser,
  writePendingPhoneFixToFirestore,
  triggerAutomaticBackup,
  unblockBossEverywhere,
  verifiedWhatsappTokens,
  verifyBossCredential,
  verifyOtpCode,
  verifySessionToken,
  whitelistBossIp,
  whatsappOtpStore,
} from './serverContext.ts';
import { hasFirebaseServiceAccountConfigured } from './firebaseServiceAccount.ts';

const bossSoftFailedLogins = new Map<string, { count: number; updatedAt: number }>();

export function registerUsersRoutes(app: Express): void {
  // ========================
  // PUBLIC CATALOG & DATA
  // ========================
  app.get('/api/public/bootstrap', optionalAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    expireOutdatedSubscriptions();
    const r32Settings = await resolveAuthoritativeR32Bundle(db);
    const todayIso = new Date().toISOString().slice(0, 10);
    // RÈGLE D'OR : Seuls les profils ACTIFS sont visibles aux clients (sans avenue ni numéro de parcelle ni téléphone brut)
    const activeProviders = db.providers
      .filter((p) => p.subscriptionStatus === 'ACTIF')
      .map(sanitizePublicProvider);
    const activeSellerIds = new Set(activeProviders.map((p) => p.id));
    const visibleMaterials = db.materials
      .filter((m) => {
        if (!activeSellerIds.has(m.sellerId)) return false;
        if (m.inStock !== true || m.visible === false) return false;
        const st = String(m.statut || m.status || '').trim().toLowerCase();
        if (st && st !== 'approuve' && st !== 'approuvee') return false;
        return true;
      })
      .map(sanitizePublicMaterial);
    const validatedJobs = db.jobs.filter((j) => j.status === 'VALIDÉE');
    const publicReviews = db.reviews.filter((r) => !r.hidden);
    const activeDepartments = db.departments.filter((d) => d.active).sort((a, b) => a.order - b.order);

    // Détection silencieuse du visiteur pour les 5 zones secrètes publicitaires
    const authUser = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const isAdminCaller = req.authUser?.role === 'ADMIN';
    const qCountry = typeof req.query.country === 'string' ? sanitizeText(req.query.country, 60) : '';
    const qProvince = typeof req.query.province === 'string' ? sanitizeText(req.query.province, 60) : '';
    const qVille = typeof req.query.ville === 'string' ? sanitizeText(req.query.ville, 60) : '';
    const headerCountry = detectCountryHeaderSync(req);
    const visitorCountry = authUser?.country || qCountry || headerCountry || 'RDC';
    const visitorZone = {
      pays: visitorCountry,
      continent: inferContinentFromCountry(visitorCountry),
      province: authUser?.currentProvince || authUser?.province || qProvince || 'Kinshasa',
      ville: authUser?.currentCommune || authUser?.commune || qVille || 'Gombe',
      zone: 'PROVINCE' as const,
      source: authUser ? 'account' : qProvince || qVille ? 'manual' : headerCountry ? 'ip' : 'default',
    };

    const rawVisibleAds = resolveBillboardAds(db, true);
    const visibleAds = rawVisibleAds
      .filter((ad) => isAdminCaller || shouldShowBillboardAdForZone(ad, visitorZone))
      .map((ad) => {
        if (isAdminCaller) return ad;
        // SÉCURITÉ SECRÈTE : ne JAMAIS exposer les zones secrètes au public / DevTools
        const {
          zone_secrete: _z,
          continent_secret: _c,
          pays_secret: _p,
          province_secrete: _pr,
          ville_secrete: _v,
          allProvinces: _ap,
          ...publicAd
        } = ad;
        return publicAd as BillboardAd;
      });

    const activePartners = (db.partners || [])
      .filter((p) => {
        const effStatus: PartnerStatus = p.status || (p.active ? 'ACTIF' : 'EN_PAUSE');
        if (!p.active || effStatus !== 'ACTIF') return false;
        if (p.contractEndDate && p.contractEndDate < todayIso) return false;
        return true;
      })
      .sort((a, b) => a.order - b.order);
    const safeSiteSettings = {
      ...db.siteSettings,
      temps_veille_secondes: r32Settings.maintenance_standby.temps_veille_secondes,
    };
    if ((safeSiteSettings.heroSubtitle || '').trim().toLowerCase().startsWith('oza na posa ya moto ya musala')) {
      safeSiteSettings.heroSubtitle = 'Trouvez un expert vérifié, matériaux ou emploi près de chez vous.';
    }

    const panneauEnabled = r32Settings.panneau_etat.enabled !== false;
    const partenairesEnabled = r32Settings.partenaires_config.bannerEnabled !== false;
    const publicBroadcasts =
      r32Settings.bande_annonces.items.length > 0 ? r32Settings.bande_annonces.items : db.broadcasts || [];

    res.json({
      departments: activeDepartments,
      providers: activeProviders,
      materials: visibleMaterials,
      machineryFleet: db.machineryFleet || [],
      jobs: validatedJobs,
      reviews: publicReviews,
      billboardAds: isAdminCaller || panneauEnabled ? visibleAds : [],
      deletedBillboardAdIds: Array.isArray(db.deletedBillboardAdIds) ? db.deletedBillboardAdIds : [],
      espacePosts: (db.espacePosts || []).filter((p) => !p.hidden).map(sanitizePublicEspacePost),
      partners: isAdminCaller || partenairesEnabled ? activePartners : [],
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      siteSettings: safeSiteSettings,
      exchangeRates: {
        usdToCdf: r32Settings.taux.usdToCdf,
        eurToCdf: r32Settings.taux.eurToCdf,
        updatedAt: r32Settings.taux.updatedAt || db.exchangeRates.updatedAt,
      },
      broadcasts: publicBroadcasts,
      r32Settings,
    });
  });

  app.post('/api/public/visit', optionalAuth, (req: AuthenticatedRequest, res) => {
    const fp = getClientFingerprint(req, req.authUser?.id);
    const visitLimit = checkPublicActionRateLimit(`visit:${fp}`, 1, 5000);
    if (!visitLimit.allowed) {
      res.json({ ok: true, deduplicated: true });
      return;
    }
    const db = getDb();
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (!db.visitorStats || typeof db.visitorStats !== 'object') {
      db.visitorStats = { total: 0, dailyLog: {} };
    }
    if (!db.visitorStats.dailyLog || typeof db.visitorStats.dailyLog !== 'object') {
      db.visitorStats.dailyLog = {};
    }
    db.visitorStats.total = (Number(db.visitorStats.total) || 0) + 1;
    db.visitorStats.dailyLog[todayStr] = (Number(db.visitorStats.dailyLog[todayStr]) || 0) + 1;
    saveDatabase();
    res.json({ ok: true });
  });

  app.get('/api/public/broadcasts', async (_req, res) => {
    const db = getDb();
    const r32Settings = await resolveAuthoritativeR32Bundle(db);
    const items =
      r32Settings.bande_annonces.items.length > 0 ? r32Settings.bande_annonces.items : db.broadcasts || [];
    res.json({ broadcasts: items, bandeAnnonces: r32Settings.bande_annonces });
  });

  app.get('/api/public/country-access', async (req, res) => {
    const db = getDb();
    const { code: detectedCountryCode, detectedFrom } = await detectCountryFromRequest(req);
    const payload = buildCountryRestrictionPayload(db.countryRestrictions);
    const status: CountryRestrictionStatus =
      payload.countryStatuses[detectedCountryCode] || 'AUTHORIZED';
    res.json({
      detectedCountryCode,
      detectedFrom,
      status,
      ...payload,
    });
  });

  // =========================================================================
  // DÉBLOCAGE D'URGENCE DE LA CLÉ EMAIL (ÉCRAN DE CONNEXION SANS BLOCAGE 2FA)
  // =========================================================================
  app.post('/api/auth/admin-email-setup-unlock', (req, res) => {
    const ip = getClientIp(req);
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isBossEmail(email)) {
      res.status(403).json({ error: 'Accès non autorisé avec cette adresse. Utilisez une autre adresse mail.' });
      return;
    }

    const db = getDb();
    const bossUser = db.users.find((u) => isBossEmail(u.email));
    const valid = verifyBossCredential(password, db, bossUser);

    if (!valid) {
      res.status(401).json({ error: 'Identifiants incorrects.' });
      return;
    }

    const token = crypto.randomBytes(32).toString('hex');
    bossEmailUnlockTokens.set(token, {
      expiresAt: Date.now() + 15 * 60 * 1000,
      ip,
    });

    res.json({
      ok: true,
      unlockToken: token,
      message: 'Déblocage réussi. Vous pouvez maintenant enregistrer la clé Resend.',
    });
  });

  app.put('/api/auth/admin-email-setup', (req, res) => {
    const unlockToken = typeof req.body?.unlockToken === 'string' ? req.body.unlockToken.trim() : '';
    const rawKey = typeof req.body?.resendApiKey === 'string' ? req.body.resendApiKey.trim() : '';
    const rawFrom = typeof req.body?.resendFromEmail === 'string' ? req.body.resendFromEmail.trim() : '';

    if (!unlockToken || !bossEmailUnlockTokens.has(unlockToken)) {
      res.status(401).json({ error: 'Session de déblocage expirée ou invalide. Veuillez ressaisir vos identifiants.' });
      return;
    }

    const rec = bossEmailUnlockTokens.get(unlockToken)!;
    if (Date.now() > rec.expiresAt) {
      bossEmailUnlockTokens.delete(unlockToken);
      res.status(401).json({ error: 'Session de déblocage expirée.' });
      return;
    }

    if (!rawKey || rawKey.length < 10) {
      res.status(400).json({ error: 'Clé API Resend invalide (doit contenir au moins 10 caractères).' });
      return;
    }

    const db = getDb();
    if (!db.bossSettings) {
      db.bossSettings = {};
    }

    db.bossSettings.resendApiKey = rawKey;
    db.bossSettings.resendApiKeyEnc = encryptSecretCode(rawKey);
    db.bossSettings.resendFromEmail = (rawFrom && rawFrom.includes('@')) ? rawFrom : 'contact@nayopro.pro';
    db.bossSettings.updatedAt = new Date().toISOString();
    db.bossSettings.updatedBy = 'boss-emergency-setup';
    saveDatabase(db);

    bossEmailUnlockTokens.delete(unlockToken);

    addAdminLog(
      'Clé Resend enregistrée en base via déblocage d’urgence Boss',
      `Expéditeur: ${db.bossSettings.resendFromEmail}`,
      'Configuration Secours Boss',
      getClientIp(req)
    );

    res.json({
      ok: true,
      message: 'Clé Resend enregistrée avec succès dans la base de données ! Vous pouvez maintenant vous connecter.',
    });
  });

  // REDIRECTION PRIVÉE WHATSAPP / APPEL NORMAL (ne jamais exposer les vrais numéros dans le DOM public)
  app.get('/api/contact/go/:kind/:id', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const isAdminCaller = req.authUser?.role === 'ADMIN' && !req.authUser?.isClientPreview;
    const kind = sanitizeText(req.params.kind, 20).toLowerCase();
    const id = sanitizeText(req.params.id, 80);
    const channel = sanitizeText(req.query.channel, 20).toLowerCase() === 'tel' ? 'tel' : 'whatsapp';
    const text = sanitizeText(req.query.text, 400);

    let rawPhone = '';

    if (kind === 'provider') {
      const prov = db.providers.find((p) => p.id === id);
      if (!prov || (!isAdminCaller && prov.subscriptionStatus !== 'ACTIF')) {
        res.status(404).json({ error: 'Prestataire introuvable ou indisponible.' });
        return;
      }
      if (channel === 'tel' && prov.availability === 'Occupé') {
        res.status(409).json({ error: 'Expert actuellement occupé.' });
        return;
      }
      rawPhone = prov.phone;
    } else if (kind === 'material') {
      const mat = db.materials.find((m) => m.id === id);
      if (!mat) {
        res.status(404).json({ error: 'Produit introuvable.' });
        return;
      }
      const seller = db.providers.find((p) => p.id === mat.sellerId);
      if (seller && !isAdminCaller && seller.subscriptionStatus !== 'ACTIF') {
        res.status(404).json({ error: 'Vendeur temporairement indisponible.' });
        return;
      }
      rawPhone = seller?.phone || mat.sellerPhone || '';
    } else if (kind === 'espace') {
      const post = (db.espacePosts || []).find((p) => p.id === id);
      if (!post || (!isAdminCaller && post.hidden)) {
        res.status(404).json({ error: 'Publication introuvable ou masquée.' });
        return;
      }
      const owner = db.users.find((u) => u.id === post.authorUserId);
      if (owner?.suspended && !isAdminCaller) {
        res.status(404).json({ error: 'Contact indisponible.' });
        return;
      }
      rawPhone = owner?.phone || post.authorPhone || '';
    } else if (kind === 'ad') {
      const ad = db.billboardAds.find((a) => a.id === id);
      if (!ad || (!isAdminCaller && ad.status !== 'ACTIVE')) {
        res.status(404).json({ error: 'Publicité introuvable ou inactive.' });
        return;
      }
      const prov = ad.providerId ? db.providers.find((p) => p.id === ad.providerId) : undefined;
      const linkedUser = ad.linkedUserId ? db.users.find((u) => u.id === ad.linkedUserId) : undefined;
      if (!isAdminCaller && ((prov && prov.subscriptionStatus === 'SUSPENDU') || linkedUser?.suspended)) {
        res.status(404).json({ error: 'Contact annonceur temporairement suspendu.' });
        return;
      }
      rawPhone =
        ad.isFounderAd || ad.providerId === 'admin-founder'
          ? ad.whatsappLink || db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE
          : prov?.phone || linkedUser?.phone || ad.whatsappLink || db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE;
    } else {
      res.status(400).json({ error: 'Type de contact invalide.' });
      return;
    }

    const isFounderAd = kind === 'ad';
    const fallbackPhone = isFounderAd ? (db.siteSettings?.supportWhatsapp || ADMIN_SUPPORT_PHONE) : '';
    const effectiveRaw = (rawPhone || fallbackPhone).trim();
    let waDigits = effectiveRaw.replace(/[^\d]/g, '');
    if (waDigits.startsWith('0') && waDigits.length === 10) {
      waDigits = `243${waDigits.slice(1)}`;
    } else if (!waDigits || waDigits.length < 8) {
      if (isFounderAd) {
        waDigits = BRAND_INFO.phoneRaw;
      } else {
        res.redirect(302, `/?platformContact=${encodeURIComponent(kind)}&contactId=${encodeURIComponent(id)}`);
        return;
      }
    }

    if (channel === 'tel') {
      res.redirect(302, `tel:+${waDigits}`);
      return;
    }
    const msgParam = text ? `?text=${encodeURIComponent(text)}` : '';
    res.redirect(302, `https://wa.me/${waDigits}${msgParam}`);
  });

  const contactIntentCache = new Map<string, number>();

  app.post('/api/contact/intent', optionalAuth, (req: AuthenticatedRequest, res) => {
    const prefetch = req.headers['sec-purpose'] || req.headers['purpose'];
    if (prefetch) {
      res.json({ ok: true });
      return;
    }
    const db = getDb();
    const kind = sanitizeText(req.body?.kind, 20).toLowerCase();
    const id = sanitizeText(req.body?.id, 80);
    const channel = sanitizeText(req.body?.channel, 20).toLowerCase() === 'tel' ? 'tel' : 'whatsapp';
    const sourceBlock = sanitizeText(req.body?.sourceBlock, 40) || kind;

    const ip = getClientIp(req);
    const ua = typeof req.headers['user-agent'] === 'string' ? req.headers['user-agent'] : '';
    const visitorKey = `${ip}_${crypto.createHash('sha256').update(ua).digest('hex').slice(0, 16)}`;
    const intentKey = `${kind}_${id}_${channel}_${visitorKey}`;
    const now = Date.now();
    if (now - (contactIntentCache.get(intentKey) || 0) < 3000) {
      res.json({ ok: true });
      return;
    }
    contactIntentCache.set(intentKey, now);
    if (contactIntentCache.size > 5000) {
      const oldest = contactIntentCache.keys().next().value;
      if (oldest) contactIntentCache.delete(oldest);
    }

    let targetName = 'NAYOpro';
    let targetMatricule = 'NAYO-PRO';
    let service = 'Contact direct';
    let targetProviderId: string | undefined;

    if (kind === 'provider') {
      const prov = db.providers.find((p) => p.id === id);
      if (prov) {
        targetName = prov.name;
        targetMatricule = prov.matricule || 'NAYO-EX';
        service = prov.profession;
        targetProviderId = prov.id;
      }
    } else if (kind === 'material') {
      const mat = db.materials.find((m) => m.id === id);
      if (mat) {
        const seller = db.providers.find((p) => p.id === mat.sellerId);
        targetName = seller?.name || mat.supplier;
        targetMatricule = seller?.matricule || 'NAYO-VD';
        service = mat.name;
        targetProviderId = seller?.id;
      }
    } else if (kind === 'espace') {
      const post = (db.espacePosts || []).find((p) => p.id === id);
      if (post) {
        targetName = post.authorName;
        targetMatricule = post.authorMatricule || 'NAYO-CL';
        service = post.title;
      }
    } else if (kind === 'ad') {
      const ad = db.billboardAds.find((a) => a.id === id);
      if (ad) {
        targetName = ad.isFounderAd ? 'NAYOpro' : ad.providerName;
        targetMatricule = ad.linkedClientMatricule || 'NAYO-PUB';
        service = ad.title;
      }
    } else {
      res.json({ ok: true });
      return;
    }

    const caller = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const nowIso = new Date().toISOString();
    if (channel === 'tel') {
      if (!Array.isArray(db.callLogs)) db.callLogs = [];
      db.callLogs.unshift({
        id: `call-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        callerUserId: caller?.id,
        callerName: caller?.name || 'Visiteur NAYOpro',
        callerMatricule: caller?.matricule || 'VISITEUR',
        targetProviderId,
        targetName,
        targetMatricule,
        service,
        sourceBlock,
        createdAt: nowIso,
      });
    }
    recordTraceability({
      category: kind === 'ad' ? 'PUB' : 'APPEL',
      actorUserId: caller?.id,
      actorName: caller?.name || 'Visiteur NAYOpro',
      actorMatricule: caller?.matricule || 'VISITEUR',
      actorPhone: caller?.phone,
      targetName,
      targetMatricule,
      summary: `${channel === 'tel' ? 'Appel normal' : 'Contact WhatsApp'} vers ${targetName} (${targetMatricule}) — ${service} [${sourceBlock}].`,
      refCode: id,
    });
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/providers/:id/view', optionalAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const provider = db.providers.find((p) => p.id === req.params.id && p.subscriptionStatus === 'ACTIF');
    if (!provider) {
      res.status(404).json({ error: 'Profil non disponible.' });
      return;
    }
    const fp = getClientFingerprint(req, req.authUser?.id);
    const viewLimit = checkPublicActionRateLimit(`prov-view:${provider.id}:${fp}`, 1, 15 * 60 * 1000);
    if (!viewLimit.allowed) {
      res.json({ viewsCount: provider.viewsCount, deduplicated: true });
      return;
    }
    provider.viewsCount += 1;
    saveDatabase();
    res.json({ viewsCount: provider.viewsCount });
  });

  // ========================
  // AUTHENTICATION & SECURITY
  // ========================
  app.get('/api/auth/admin-status', (req, res) => {
    try {
      const db = getDb();
      const ip = getClientIp(req);
      const now = Date.now();
      const envConfigured = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
      if (isBossWhitelistedIp(ip)) {
        if (db.adminIpSecurity && db.adminIpSecurity[ip]) {
          delete db.adminIpSecurity[ip];
          saveDatabase(db);
        }
        res.json({
          configured: envConfigured || Boolean(db.adminCredentialHash),
          envOverride: envConfigured,
        });
        return;
      }
      const sec = pruneAndGetAdminIpSecurity(db, ip, now);
      let blockedTier: '30m' | '24h' | undefined;
      let retryUntil: number | undefined;
      if (sec && sec.bannedUntil > now) {
        blockedTier = '24h';
        retryUntil = sec.bannedUntil;
      } else if (sec && sec.lockedUntil > now) {
        blockedTier = '30m';
        retryUntil = sec.lockedUntil;
      }
      res.json({
        configured: envConfigured || Boolean(db.adminCredentialHash),
        envOverride: envConfigured,
        ...(blockedTier ? { blockedTier, retryUntil } : {}),
      });
    } catch (err) {
      console.error('admin-status error:', err);
      res.status(500).json({ error: 'Erreur vérification statut administrateur.' });
    }
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const payload = verifySessionToken(authHeader.slice(7).trim());
      if (payload?.isClientPreview) {
        if (payload.jti) {
          clientPreviewSandboxes.delete(payload.jti);
        }
      } else if (payload) {
        if (payload.jti) {
          adminSessionActivity.delete(payload.jti);
        }
        const db = getDb();
        const now = Date.now();
        let dirty = false;
        if (payload.role === 'ADMIN' && payload.jti) {
          const currentRevoked = Array.isArray(db.revokedAdminJtis)
            ? db.revokedAdminJtis.filter((r) => r && r.exp > now)
            : [];
          if (!currentRevoked.some((r) => r.jti === payload.jti)) {
            currentRevoked.push({ jti: payload.jti, exp: payload.exp });
          }
          db.revokedAdminJtis = currentRevoked;
          dirty = true;
        }
        const user = db.users.find((u) => u.id === payload.sub);
        if (user && (payload.v ?? 1) === getUserSessionVersion(user)) {
          if (!IS_SERVERLESS_RUNTIME) {
            user.sessionVersion = getUserSessionVersion(user) + 1;
            dirty = true;
          }
          if (user.role === 'ADMIN') {
            for (const [sandboxKey, entry] of clientPreviewSandboxes.entries()) {
              if (entry.adminUserId === user.id) {
                clientPreviewSandboxes.delete(sandboxKey);
              }
            }
          }
        }
        if (dirty) {
          saveDatabase(db);
        }
      }
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser?.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    res.json({ user: sanitizeUser(user), provider });
  });

  app.post('/api/auth/whatsapp-send-code', (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `wa-otp:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de demandes de code WhatsApp. Patientez quelques minutes.' });
      return;
    }

    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    if (normalizedPhone.length < 9) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Numéro WhatsApp invalide (ex: +243 812 345 678).' });
      return;
    }

    const hasLiveGateway = Boolean(process.env.WHATSAPP_API_TOKEN?.trim());
    const allowSandboxPreview =
      process.env.NODE_ENV !== 'production' &&
      process.env.ENABLE_WHATSAPP_SANDBOX_PREVIEW?.trim().toLowerCase() === 'true';
    if (!hasLiveGateway && !allowSandboxPreview) {
      res.status(503).json({
        error: 'Service OTP WhatsApp temporairement indisponible (passerelle WhatsApp non configurée).',
      });
      return;
    }

    const mode = sanitizeText(req.body?.mode, 20) || 'register';
    const db = getDb();
    const founderPhone = getEffectiveFounderPhone(db);
    const existing = db.users.find((u) => normalizeKinshasaPhone(u.phone) === normalizedPhone && !u.inactiveCleanedAt);
    if ((founderPhone && isSamePhoneNumber(phone, founderPhone)) || existing?.role === 'ADMIN') {
      if (mode === 'forgot') {
        res.status(404).json({ error: 'Aucun compte NAYOpro trouvé avec ce numéro WhatsApp.' });
      } else {
        res.status(403).json({ error: 'Accès non autorisé avec ce numéro. Utilisez un autre numéro.' });
      }
      return;
    }
    if (mode === 'register' && isPhoneBlocked(db, normalizedPhone)) {
      res.status(403).json({ error: 'Ce numéro WhatsApp a été bloqué définitivement par la sécurité NAYOpro.' });
      return;
    }
    if (mode === 'register' && existing) {
      res.status(409).json({ error: '1 WhatsApp = 1 compte. Ce numéro est déjà inscrit sur NAYOpro.' });
      return;
    }
    if (mode === 'forgot' && !existing) {
      res.status(404).json({ error: 'Aucun compte NAYOpro trouvé avec ce numéro WhatsApp.' });
      return;
    }

    const now = Date.now();
    for (const [k, entry] of whatsappOtpStore.entries()) {
      if (now > entry.expiresAt) whatsappOtpStore.delete(k);
    }
    const otpCode = String(crypto.randomInt(100000, 1000000));
    const codeHash = crypto.createHash('sha256').update(otpCode).digest('hex');
    whatsappOtpStore.set(normalizedPhone, {
      codeHash,
      expiresAt: now + 10 * 60 * 1000,
      attempts: 0,
    });

    res.json({
      ok: true,
      normalizedPhone,
      expiresInSec: 600,
      ...(allowSandboxPreview && !hasLiveGateway ? { sandboxCode: otpCode } : {}),
      message: hasLiveGateway
        ? 'Un code de vérification WhatsApp à 6 chiffres vient d’être envoyé sur votre numéro.'
        : `Mode Aperçu Local : votre code de vérification WhatsApp est ${otpCode}.`,
    });
  });

  app.post('/api/auth/whatsapp-verify-code', (req, res) => {
    const ip = getClientIp(req);
    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    const rateKey = `wa-verify:${ip}:${normalizedPhone || 'empty'}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives de vérification OTP. Patientez quelques minutes.' });
      return;
    }

    const code = sanitizeText(req.body?.code, 12).replace(/\s+/g, '');
    const record = whatsappOtpStore.get(normalizedPhone);
    if (!record || Date.now() > record.expiresAt) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Code WhatsApp expiré ou introuvable. Demandez un nouveau code.' });
      return;
    }
    if (record.attempts >= 5) {
      whatsappOtpStore.delete(normalizedPhone);
      recordAuthFailure(rateKey);
      res.status(429).json({ error: 'Trop de tentatives erronées. Demandez un nouveau code.' });
      return;
    }
    const candidateHash = crypto.createHash('sha256').update(code).digest('hex');
    if (!timingSafeEqualSecret(candidateHash, record.codeHash)) {
      record.attempts += 1;
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Code WhatsApp incorrect.' });
      return;
    }

    whatsappOtpStore.delete(normalizedPhone);
    clearAuthFailures(rateKey);
    const now = Date.now();
    for (const [k, entry] of verifiedWhatsappTokens.entries()) {
      if (now > entry.expiresAt) verifiedWhatsappTokens.delete(k);
    }
    const verificationToken = crypto.randomBytes(24).toString('hex');
    verifiedWhatsappTokens.set(verificationToken, {
      normalizedPhone,
      expiresAt: now + 30 * 60 * 1000,
    });
    res.json({ ok: true, verificationToken, normalizedPhone });
  });

  // SAUVEGARDE AUTOMATIQUE BROUILLON INSCRIPTION INCOMPLÈTE (VISIBLE CHEZ L'ADMIN)
  app.post('/api/auth/registration-draft', (req, res) => {
    const ip = getClientIp(req);
    const draftLimit = checkPublicActionRateLimit(`reg-draft:${ip}`, 15, 10 * 60 * 1000);
    if (!draftLimit.allowed) {
      res.setHeader('Retry-After', String(draftLimit.retryAfterSec));
      res.status(429).json({ error: 'Trop de sauvegardes de brouillon. Réessayez dans un instant.' });
      return;
    }
    const db = getDb();
    const name = sanitizeText(req.body?.name, 100);
    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60);
    const accountChoice = sanitizeText(req.body?.accountChoice, 20).toUpperCase() || 'CLIENT';
    const profession = sanitizeText(req.body?.profession, 100) || undefined;
    const stepLabel = sanitizeText(req.body?.stepLabel, 80) || 'Formulaire commencé';

    if (name.length < 2 && normalizedPhone.length < 6) {
      res.json({ ok: true, skipped: true });
      return;
    }
    if (normalizedPhone && db.users.some((u) => !u.inactiveCleanedAt && normalizeKinshasaPhone(u.phone) === normalizedPhone)) {
      res.json({ ok: true, alreadyRegistered: true });
      return;
    }

    if (!Array.isArray(db.registrationDrafts)) db.registrationDrafts = [];
    const now = new Date().toISOString();
    const existing = db.registrationDrafts.find(
      (d) =>
        (normalizedPhone.length >= 8 && normalizeKinshasaPhone(d.phone || '') === normalizedPhone) ||
        (!normalizedPhone && name && d.name === name && d.commune === commune)
    );
    let draft: RegistrationDraft;
    if (existing) {
      existing.name = name || existing.name;
      existing.phone = phone || existing.phone;
      existing.province = province || existing.province;
      existing.commune = commune || existing.commune;
      existing.accountChoice = accountChoice || existing.accountChoice;
      existing.profession = profession || existing.profession;
      existing.stepLabel = stepLabel;
      existing.updatedAt = now;
      draft = existing;
    } else {
      draft = {
        id: `draft-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        name: name || 'Visiteur en cours',
        phone: phone || undefined,
        province,
        commune: commune || undefined,
        accountChoice,
        profession,
        stepLabel,
        createdAt: now,
        updatedAt: now,
      };
      db.registrationDrafts.unshift(draft);
      if (db.registrationDrafts.length > 100) {
        db.registrationDrafts = db.registrationDrafts.slice(0, 100);
      }
    }
    saveDatabase();
    res.json({ ok: true, draftId: draft.id });
  });

  app.post('/api/auth/register', async (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `reg:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives. Réessayez dans quelques minutes.' });
      return;
    }

    const db = getDb();
    const requestedRole = sanitizeText(req.body?.role, 20) as UserRole;
    if (requestedRole && requestedRole !== 'CLIENT') {
      res.status(400).json({
        error:
          "Inscription unifiée NAYOpro : inscrivez-vous d'abord ici et choisissez votre type de profil.",
      });
      return;
    }

    if (req.body?.conditionsAccepted !== true) {
      res.status(400).json({ error: "Veuillez cocher « J'ai lu et j'accepte les Conditions NAYOpro »." });
      return;
    }

    const name = sanitizeText(req.body?.name, 100);
    const phone = sanitizeText(req.body?.phone, 40);
    const email = sanitizeText(req.body?.email, 160).toLowerCase();
    const effectiveFounderEmail = getEffectiveFounderEmail(db).toLowerCase();
    const isProtectedAdminEmail = Boolean(
      email &&
        (isBossEmail(email) ||
          normalizeBossEmail(email) === normalizeBossEmail(effectiveFounderEmail) ||
          db.users.some((u) => u.role === 'ADMIN' && u.email && u.email.toLowerCase() === email))
    );
    if (isProtectedAdminEmail) {
      recordPlanetaryAttack(req, 'Tentative inscription client avec adresse protégée', false);
      res.status(403).json({
        error: 'Accès non autorisé avec cette adresse. Utilisez une autre adresse mail.',
      });
      return;
    }
    const phoneCheck = validateStrictPhone(phone, {
      required: false,
      countryCode: typeof req.body?.countryCode === 'string' ? req.body.countryCode : undefined,
      dialCode: typeof req.body?.dialCode === 'string' ? req.body.dialCode : undefined,
    });
    if (phone && !phoneCheck.ok) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }
    const normalizedPhone = phoneCheck.ok ? phoneCheck.normalized : '';
    const hasValidPhone = Boolean(phone && phoneCheck.ok);
    const founderPhone = getEffectiveFounderPhone(db);
    const isProtectedAdminPhone = Boolean(
      hasValidPhone &&
        ((founderPhone && isSamePhoneNumber(phone, founderPhone)) ||
          db.users.some((u) => u.role === 'ADMIN' && u.phone && isSamePhoneNumber(u.phone, phone)))
    );
    if (isProtectedAdminPhone) {
      recordPlanetaryAttack(req, 'Tentative inscription client avec numéro protégé', false);
      res.status(403).json({
        error: 'Accès non autorisé avec ce numéro. Utilisez un autre numéro.',
      });
      return;
    }
    const canonicalPhone = hasValidPhone ? phoneCheck.canonical : '';
    const hasValidEmail = Boolean(email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email));
    const province = sanitizeText(req.body?.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || 'Gombe';
    const quartier = sanitizeText(req.body?.quartier, 80);
    const avenue = sanitizeText(req.body?.avenue, 100);
    const parcelNumber = sanitizeText(req.body?.parcelNumber, 40);
    const secretCode = sanitizeText(req.body?.secretCode, 10).replace(/\s+/g, '');
    const password = typeof req.body?.password === 'string' && req.body.password.length >= 4
      ? req.body.password
      : secretCode;
    const verificationToken = sanitizeText(req.body?.verificationToken, 100);
    if (
      isAttachmentOverSizeLimit(req.body?.avatarDataUrl) ||
      isAttachmentOverSizeLimit(req.body?.companyLogoDataUrl) ||
      isAttachmentOverSizeLimit(req.body?.idDocPhotoUrl) ||
      isAttachmentOverSizeLimit(req.body?.diplomaDocUrl)
    ) {
      res.status(400).json({
        error: 'Photo trop lourde (max 10 Mo). Compressez ou choisissez une photo plus légère.',
      });
      return;
    }

    const avatarDataUrl =
      isSafeRemoteMediaUrl(req.body?.avatarDataUrl) || isSafeAttachmentDataUrl(req.body?.avatarDataUrl);
    const companyLogoDataUrl =
      isSafeRemoteMediaUrl(req.body?.companyLogoDataUrl) || isSafeAttachmentDataUrl(req.body?.companyLogoDataUrl);

    if (req.body?.avatarAuthenticity?.isAiSuspected === true || req.body?.logoAuthenticity?.isAiSuspected === true) {
      res.status(400).json({ error: AI_PHOTO_REJECT_MESSAGE });
      return;
    }

    if (secretCode && !/^\d{4}$/.test(secretCode)) {
      res.status(400).json({ error: 'Le Code Secret doit contenir exactement 4 chiffres (ex: 4829).' });
      return;
    }

    if (name.length < 2 || (!hasValidPhone && !hasValidEmail) || !province || !commune || (!secretCode && password.length < 4)) {
      recordAuthFailure(rateKey);
      res.status(400).json({
        error:
          'Veuillez remplir votre Nom complet, Téléphone OU Email, Province, Commune et votre Code Secret à 4 chiffres.',
      });
      return;
    }

    if (hasValidPhone && isPhoneBlocked(db, normalizedPhone)) {
      res.status(403).json({
        error: "Ce numéro WhatsApp a été bloqué définitivement pour sécurité. Impossible de créer un compte.",
      });
      return;
    }

    let whatsappVerified = false;
    if (verificationToken && hasValidPhone) {
      const vt = verifiedWhatsappTokens.get(verificationToken);
      if (!vt || Date.now() > vt.expiresAt || vt.normalizedPhone !== normalizedPhone) {
        res.status(400).json({ error: 'Vérification WhatsApp expirée. Veuillez revérifier votre numéro.' });
        return;
      }
      verifiedWhatsappTokens.delete(verificationToken);
      whatsappVerified = true;
    }

    if (hasValidPhone && db.users.some((u) => !u.inactiveCleanedAt && u.phone && normalizeKinshasaPhone(u.phone) === normalizedPhone)) {
      res.status(409).json({ error: '1 WhatsApp = 1 compte. Un compte existe déjà avec ce numéro WhatsApp.' });
      return;
    }
    if (hasValidEmail && db.users.some((u) => !u.inactiveCleanedAt && u.email && u.email.toLowerCase() === email)) {
      res.status(409).json({ error: '1 E-mail = 1 compte. Un compte existe déjà avec cette adresse e-mail.' });
      return;
    }

    const deletedSet = new Set(Array.isArray(db.deletedUserIds) ? db.deletedUserIds : []);
    if (hasValidPhone) {
      const fsPhoneMatch = await Promise.race([
        lookupFirestoreUserForLogin(canonicalPhone || phone).catch(() => null),
        sleepMs(1800).then(() => null),
      ]);
      if (fsPhoneMatch && !deletedSet.has(fsPhoneMatch.id)) {
        if (fsPhoneMatch.role === 'ADMIN') {
          res.status(403).json({ error: 'Accès non autorisé avec ce numéro. Utilisez un autre numéro.' });
          return;
        }
        res.status(409).json({ error: '1 WhatsApp = 1 compte. Un compte existe déjà avec ce numéro WhatsApp.' });
        return;
      }
    }
    if (hasValidEmail) {
      const fsEmailMatch = await Promise.race([
        lookupFirestoreUserForLogin(email).catch(() => null),
        sleepMs(1800).then(() => null),
      ]);
      if (fsEmailMatch && !deletedSet.has(fsEmailMatch.id)) {
        if (fsEmailMatch.role === 'ADMIN' || isBossEmail(fsEmailMatch.email || '')) {
          res.status(403).json({ error: 'Accès non autorisé avec cette adresse. Utilisez une autre adresse mail.' });
          return;
        }
        res.status(409).json({ error: '1 E-mail = 1 compte. Un compte existe déjà avec cette adresse e-mail.' });
        return;
      }
    }

    const accountChoiceRaw = sanitizeText(req.body?.accountChoice, 20).toUpperCase();
    const accountChoice: 'CLIENT' | 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'CV' =
      accountChoiceRaw === 'EXPERT' ||
      accountChoiceRaw === 'VENDEUR' ||
      accountChoiceRaw === 'FOURNISSEUR' ||
      accountChoiceRaw === 'ENTREPRISE' ||
      accountChoiceRaw === 'CV'
        ? (accountChoiceRaw as 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE' | 'CV')
        : 'CLIENT';

    const r32Bundle = await resolveAuthoritativeR32Bundle(db);
    const regCheck = isRegistrationRoleAllowed(r32Bundle.inscriptions_config, accountChoice);
    if (!regCheck.allowed) {
      res.status(403).json({
        error: regCheck.message,
        registrationsClosed: true,
      });
      return;
    }

    if (accountChoice === 'ENTREPRISE' && !companyLogoDataUrl) {
      res.status(400).json({ error: "Le logo de l'entreprise est obligatoire pour créer un compte ENTREPRISE." });
      return;
    }
    if (accountChoice === 'FOURNISSEUR' && !avatarDataUrl) {
      res.status(400).json({ error: 'Votre photo personnelle est obligatoire pour créer un compte FOURNISSEUR.' });
      return;
    }
    if (accountChoice === 'VENDEUR' && !avatarDataUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour créer un compte VENDEUR.' });
      return;
    }
    if (accountChoice === 'EXPERT' && !avatarDataUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour créer un compte EXPERT.' });
      return;
    }

    const serverFbCfg = readServerFirebaseConfig();
    if (!serverFbCfg || !hasFirebaseServiceAccountConfigured(serverFbCfg.projectId)) {
      res.status(503).json({
        error: "L'inscription est momentanément indisponible (persistance Firestore serveur non configurée). Aucun compte créé.",
      });
      return;
    }

    const now = new Date().toISOString();
    const userId = `usr-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const rawLat = Number(req.body?.gpsLat);
    const rawLng = Number(req.body?.gpsLng);
    const gpsLat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? Number(rawLat.toFixed(5)) : null;
    const gpsLng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? Number(rawLng.toFixed(5)) : null;
    const canTravel = Boolean(req.body?.canTravel);

    let role: UserRole = 'CLIENT';
    let matricule = '';
    let jobMatricule: string | undefined;
    let jobStatus: 'EN ATTENTE' | 'ACTIF' | undefined;
    let provider: ExpertProfile | null = null;
    const cvSummary = sanitizeText(req.body?.cvSummary, 500) || undefined;

    let createdIdentityVerification: IdentityVerificationRecord | null = null;
    if (accountChoice === 'CV') {
      jobMatricule = await allocateUniqueMatriculeOnline('CV', db);
      matricule = jobMatricule;
      jobStatus = 'EN ATTENTE';
    } else if (
      accountChoice === 'EXPERT' ||
      accountChoice === 'VENDEUR' ||
      accountChoice === 'FOURNISSEUR' ||
      accountChoice === 'ENTREPRISE'
    ) {
      const cat: AccountCategory = accountChoice;
      role = cat === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
      const prefix: MatriculePrefix =
        cat === 'ENTREPRISE' ? 'EN' : cat === 'VENDEUR' ? 'VD' : cat === 'FOURNISSEUR' ? 'FO' : 'EX';
      matricule = await allocateUniqueMatriculeOnline(prefix, db);
      const profession =
        sanitizeText(req.body?.profession, 100) ||
        (cat === 'ENTREPRISE'
          ? 'Entreprise de Services'
          : cat === 'FOURNISSEUR'
            ? 'Fournisseur Grossiste'
            : cat === 'VENDEUR'
              ? 'Vendeur Matériaux'
              : 'Expert Indépendant');
      const departmentId = sanitizeText(req.body?.departmentId, 60) || inferDepartmentId(profession, db.departments);
      const providerId = `${cat === 'ENTREPRISE' ? 'comp' : cat === 'VENDEUR' ? 'ven' : cat === 'FOURNISSEUR' ? 'fou' : 'exp'}-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      const idDocTypeRaw = sanitizeText(req.body?.idDocType, 40).toUpperCase() as IdentityDocumentType;
      const idDocType: IdentityDocumentType = VALID_ID_DOC_TYPES.includes(idDocTypeRaw)
        ? idDocTypeRaw
        : 'CARTE_ELECTEUR';
      const idDocPhotoUrl = isSafeAttachmentDataUrl(req.body?.idDocPhotoUrl) || isSafeRemoteMediaUrl(req.body?.idDocPhotoUrl);
      const diplomaDocUrl = isSafeAttachmentDataUrl(req.body?.diplomaDocUrl) || isSafeRemoteMediaUrl(req.body?.diplomaDocUrl);
      const clientAuthVerdict = req.body?.documentAuthenticity as DocumentAuthenticityResult | undefined;
      if (idDocPhotoUrl && clientAuthVerdict?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
        res.status(400).json({
          error: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
        });
        return;
      }
      const diplomaAuthentic = Boolean(
        cat === 'EXPERT' &&
          diplomaDocUrl &&
          req.body?.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE'
      );

      const createdProvider: ExpertProfile = {
        id: providerId,
        userId,
        accountType: role,
        accountCategory: cat,
        matricule,
        name,
        profession,
        departmentId,
        province,
        commune,
        quartier: quartier || undefined,
        currentProvince: province,
        currentCommune: commune,
        canTravel,
        dispoNow: false,
        gpsLat,
        gpsLng,
        zones: [commune],
        phone: canonicalPhone,
        email: '',
        priceCdf: null,
        priceLabel: 'Prix sur devis',
        description: sanitizeText(req.body?.description, 400) || `${profession} disponible à ${commune} (${province}).`,
        // Règle 33 : personne n'obtient le badge vérifié à l'inscription — mérite uniquement
        verified: false,
        idVerified: false,
        whatsappVerified,
        verificationTier: 'NIVEAU_1',
        idDocumentDataUrl: idDocPhotoUrl || undefined,
        regulatedCertDataUrl: diplomaDocUrl || undefined,
        availability: 'Disponible',
        rating: 0,
        reviewCount: 0,
        viewsCount: 0,
        requestsCount: 0,
        declaredRevenueCdf: 0,
        avatarKey: cat === 'EXPERT' ? 'plombier' : 'entreprise',
        avatarDataUrl: cat === 'ENTREPRISE' ? companyLogoDataUrl || avatarDataUrl : avatarDataUrl,
        photoUrl: cat === 'ENTREPRISE' ? companyLogoDataUrl || avatarDataUrl : avatarDataUrl,
        companyLogoDataUrl: companyLogoDataUrl || (cat === 'ENTREPRISE' ? avatarDataUrl : undefined),
        realizations: [],
        subscriptionStatus: 'EN ATTENTE',
        subscriptionStartAt: null,
        subscriptionEndAt: null,
        activationSource: 'EN_ATTENTE',
        activatedAt: null,
        activatedBy: null,
        createdAt: now,
      };
      provider = createdProvider;
      if (idDocPhotoUrl) {
        createdIdentityVerification = {
          id: `idv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
          userId,
          providerId: createdProvider.id,
          matricule,
          fullName: name,
          phone: canonicalPhone,
          accountType: cat,
          province,
          commune,
          addressExact: [quartier, avenue, parcelNumber].filter(Boolean).join(', ') || commune,
          idDocType,
          idDocPhotoUrl,
          diplomaDocUrl: diplomaDocUrl || undefined,
          diplomaAutoVerified: false,
          authenticity: clientAuthVerdict || {
            verdict: 'EN_ATTENTE_VERIFICATION_MANUELLE',
            confidence: 0.75,
            message: 'EN ATTENTE VÉRIFICATION MANUELLE',
            signals: ['SIGNUP_UPLOAD'],
            checkedBy: 'CLIENT_HEURISTICS',
            checkedAt: now,
          },
          status: 'EN_ATTENTE',
          submittedAt: now,
          updatedAt: now,
        };
      }
    } else {
      matricule = await allocateUniqueMatriculeOnline('CL', db);
    }

    const newUser: StoredUser = {
      id: userId,
      role,
      name,
      email: hasValidEmail ? email : '',
      phone: canonicalPhone,
      whatsappVerified,
      hasSecretCode: Boolean(secretCode),
      conditionsAccepted: true,
      conditionsAcceptedAt: now,
      province,
      commune,
      quartier: quartier || undefined,
      avenue: avenue || undefined,
      parcelNumber: parcelNumber || undefined,
      currentProvince: province,
      currentCommune: commune,
      canTravel,
      gpsLat,
      gpsLng,
      avatarDataUrl: accountChoice === 'ENTREPRISE' ? companyLogoDataUrl || avatarDataUrl : avatarDataUrl,
      companyLogoDataUrl: companyLogoDataUrl || (accountChoice === 'ENTREPRISE' ? avatarDataUrl : undefined),
      matricule,
      jobMatricule,
      jobStatus,
      cvSummary,
      providerId: provider?.id,
      companyId: accountChoice === 'ENTREPRISE' ? provider?.id : undefined,
      suspended: false,
      subscriptionStatus: 'EN ATTENTE',
      subscriptionStartAt: null,
      subscriptionEndAt: null,
      activationSource: 'EN_ATTENTE',
      activatedAt: null,
      activatedBy: null,
      lastActiveAt: now,
      createdAt: now,
      passwordHash: hashPassword(password),
      secretCodeHash: secretCode ? hashPassword(secretCode) : undefined,
      secretCodeEnc: secretCode ? encryptSecretCode(secretCode) : undefined,
      sessionVersion: 1,
    };

    // 1. Écriture durable atomique dans Firestore AVANT toute validation en RAM (users + utilisateurs + auth_lookup avec exists: false)
    const durableCommit = await commitDurableRegistrationToFirestore({
      user: newUser,
      provider,
    });
    if (!durableCommit.ok) {
      if (durableCommit.code === 'ALREADY_EXISTS') {
        res.status(409).json({
          error:
            'Un compte existe déjà avec ce numéro WhatsApp, cette adresse e-mail ou ce matricule. Veuillez vous connecter.',
        });
        return;
      }
      res.status(503).json({
        error:
          "L'inscription n'a pas pu être enregistrée de façon durable dans Firestore (compte et index). Aucun compte fantôme créé : veuillez réessayer.",
      });
      return;
    }

    if (provider) {
      db.providers.unshift(provider);
    }
    if (createdIdentityVerification) {
      db.identityVerifications.unshift(createdIdentityVerification);
    }
    db.users.unshift(newUser);
    if (Array.isArray(db.deletedUserIds) && db.deletedUserIds.includes(newUser.id)) {
      db.deletedUserIds = db.deletedUserIds.filter((id) => id !== newUser.id);
    }
    if (Array.isArray(db.registrationDrafts)) {
      db.registrationDrafts = db.registrationDrafts.filter(
        (d) =>
          !(hasValidPhone && d.phone && normalizeKinshasaPhone(d.phone) === normalizedPhone) &&
          !(hasValidEmail && d.phone && d.phone.trim().toLowerCase() === email)
      );
    }
    recordTraceability({
      category: 'INSCRIPTION',
      actorUserId: newUser.id,
      actorName: newUser.name,
      actorMatricule: newUser.matricule,
      actorPhone: newUser.phone,
      province,
      commune,
      quartier: quartier || undefined,
      avenue: avenue || undefined,
      parcelNumber: parcelNumber || undefined,
      gpsLat,
      gpsLng,
      summary: `Inscription ${accountChoice} (${matricule}) — Conditions NAYOpro acceptées (${now})${whatsappVerified ? ' · WhatsApp vérifié' : ''}.`,
      refCode: matricule,
    });
    const regNotif = notifyAdminClientEvent(db, {
      type: 'INSCRIPTION',
      title: `Nouvelle inscription ${accountChoice} (${matricule})`,
      summary: `${newUser.name} (${province} / ${commune}) vient de créer un compte ${accountChoice}.`,
      clientName: newUser.name,
      clientPhone: newUser.phone,
      commune,
      refCode: matricule,
      targetMenu: 'members',
    });
    if (!saveDatabase()) {
      db.users = db.users.filter((u) => u.id !== newUser.id);
      if (provider) {
        db.providers = db.providers.filter((p) => p.id !== provider.id);
      }
      if (createdIdentityVerification) {
        db.identityVerifications = db.identityVerifications.filter((v) => v.id !== createdIdentityVerification.id);
      }
      if (Array.isArray(db.adminNotifications)) {
        db.adminNotifications = db.adminNotifications.filter((n) => n.id !== regNotif.id);
      }
      res.status(503).json({
        error: "L'inscription n'a pas pu être enregistrée sur le serveur. Aucune perte silencieuse : veuillez réessayer.",
      });
      return;
    }
    triggerAutomaticBackup('AUTO_INSCRIPTION');
    clearAuthFailures(rateKey);
    if (hasValidPhone || hasValidEmail) {
      clearCodeLoginFailuresForUser({
        rawIdentifier: canonicalPhone || email,
        user: newUser,
      });
    }

    const token = signSessionToken(newUser.id, newUser.role, getUserSessionVersion(newUser));
    res.status(201).json({
      token,
      user: sanitizeUser(newUser),
      provider: provider ? sanitizePublicProvider(provider) : null,
      durablePersisted: true,
    });
  });

  app.post('/api/auth/code-login', async (req, res) => {
    const ip = getClientIp(req);
    const rawIdentifier = sanitizeText(req.body?.identifier || req.body?.phone || req.body?.matricule || req.body?.email, 160);
    const identifierUpper = normalizeCodeLoginId(rawIdentifier);
    const identifierLower = rawIdentifier.trim().toLowerCase();
    const loginPhoneNorm = normalizeLoginIdentifierPhone(rawIdentifier);
    const normalizedPhone = loginPhoneNorm.lookupPhoneDigits;
    const secretCode = sanitizeText(req.body?.secretCode, 10).replace(/\s+/g, '');
    const rawUid = sanitizeText(req.body?.uid, 128);
    const isBossPreCheck =
      rawUid === BOSS_UID ||
      rawIdentifier.trim() === BOSS_UID ||
      isBossEmail(rawIdentifier);
    const canonicalLockId =
      normalizedPhone.length >= 8
        ? normalizedPhone
        : rawIdentifier.includes('@')
          ? identifierLower
          : identifierUpper || 'empty';
    const lockKey = `${ip}:${canonicalLockId}`;
    const existingLock = codeLoginFailures.get(lockKey);
    const now = Date.now();
    if (!isBossPreCheck && existingLock && existingLock.lockedUntil > now) {
      const remainingMin = Math.max(1, Math.ceil((existingLock.lockedUntil - now) / 60000));
      res.status(429).json({
        error: `Compte bloqué 10 minutes après 3 codes secrets erronés. Réessayez dans ${remainingMin} min.`,
      });
      return;
    }

    if (!rawIdentifier || !/^\d{4}$/.test(secretCode)) {
      res.status(400).json({ error: 'Entrez votre téléphone / email / Code Matricule et votre Code Secret à 4 chiffres.' });
      return;
    }

    const db = getDb();
    let user = db.users.find(
      (u) =>
        !u.inactiveCleanedAt &&
        (matchesUserMatricule(u, rawIdentifier) ||
          (u.email && rawIdentifier.includes('@') && u.email.trim().toLowerCase() === identifierLower) ||
          (normalizedPhone.length >= 8 && u.phone && isSamePhoneNumber(u.phone, rawIdentifier)))
    );

    const isBossCandidate = isBossPreCheck || isBossAccountMatch(db, user, rawIdentifier);
    if (!user && isBossCandidate) {
      user = ensureAdminAccount();
    }

    let firestoreCodeVerified = false;
    let firestoreMatchedUser = false;
    if (!user) {
      const fsUser = await lookupFirestoreUserForLogin(
        loginPhoneNorm.isPhone ? loginPhoneNorm.canonicalPhone : rawIdentifier
      );
      if (fsUser) {
        firestoreMatchedUser = true;
        if (fsUser.suspended) {
          res.status(403).json({
            error: 'Ce compte est bloqué par la sécurité NAYOpro. Contactez le support NAYOpro.',
          });
          return;
        }
        if (
          (fsUser.codeSecret && timingSafeEqualSecret(fsUser.codeSecret, secretCode)) ||
          (fsUser.secretHash && verifyPassword(secretCode, fsUser.secretHash)) ||
          (fsUser.passwordHash && verifyPassword(secretCode, fsUser.passwordHash))
        ) {
          firestoreCodeVerified = true;
        }
        const existingById = db.users.find((u) => u.id === fsUser.id);
        if (existingById) {
          if (fsUser.phoneStatus && (!existingById.phone || existingById.phoneStatus !== fsUser.phoneStatus)) {
            if (!existingById.phone) {
              existingById.phoneStatus = fsUser.phoneStatus;
              if (fsUser.phoneDigitsLength) existingById.phoneDigitsLength = fsUser.phoneDigitsLength;
            }
          }
          user = existingById;
        } else if (firestoreCodeVerified) {
          const nowIso = new Date().toISOString();
          const hasPendingFix = (db.pendingPhoneFixes || []).some(
            (item) => item.userId === fsUser.id && !item.resolvedAt
          );
          const syncedUser: StoredUser = {
            id: fsUser.id,
            role: fsUser.role,
            name: fsUser.name,
            email: fsUser.email,
            phone: fsUser.phone,
            phoneStatus: fsUser.phoneStatus,
            phoneDigitsLength: fsUser.phoneDigitsLength,
            pendingPhoneFix: hasPendingFix || undefined,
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
            matricule: fsUser.matricule,
            suspended: false,
            lastActiveAt: nowIso,
            createdAt: nowIso,
            passwordHash: fsUser.passwordHash || hashPassword(secretCode),
            secretCodeHash: fsUser.secretHash || hashPassword(secretCode),
            secretCodeEnc: encryptSecretCode(secretCode),
            sessionVersion: 1,
          };
          db.users.unshift(syncedUser);
          saveDatabase(db);
          user = syncedUser;
        }
      }
    }

    const handleInvalidCodeLogin = () => {
      if (isBossCandidate) {
        res.status(401).json({
          error: 'Identifiant ou code incorrect.',
          reason: 'INVALID_CREDENTIALS',
        });
        return;
      }
      const prev = codeLoginFailures.get(lockKey);
      const count = (prev && prev.lockedUntil <= now ? prev.count : 0) + 1;
      if (count >= CODE_MAX_FAILURES) {
        codeLoginFailures.set(lockKey, { count, lockedUntil: now + CODE_LOCKOUT_MS });
        res.status(429).json({
          error: '3 tentatives incorrectes : accès bloqué pendant 10 minutes pour votre sécurité.',
          reason: 'INVALID_CREDENTIALS',
        });
        return;
      }
      codeLoginFailures.set(lockKey, { count, lockedUntil: 0 });
      res.status(401).json({
        error: 'Identifiant ou code incorrect.',
        reason: 'INVALID_CREDENTIALS',
      });
    };

    if (!user && !firestoreMatchedUser) {
      handleInvalidCodeLogin();
      return;
    }

    let validSecret = Boolean(
      firestoreCodeVerified ||
      (user?.secretCodeHash && verifyPassword(secretCode, user.secretCodeHash)) ||
      (user?.passwordHash && verifyPassword(secretCode, user.passwordHash))
    );

    if (!validSecret && isBossAccountMatch(db, user, rawIdentifier)) {
      const envPass = !db.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
      if (
        (envPass && timingSafeEqualSecret(secretCode, envPass)) ||
        (db.adminPinHash && verifyPassword(secretCode, db.adminPinHash)) ||
        (db.adminCredentialHash && verifyPassword(secretCode, db.adminCredentialHash)) ||
        (user?.passwordHash && verifyPassword(secretCode, user.passwordHash))
      ) {
        validSecret = true;
      } else {
        const fsBossUser = await lookupFirestoreUserForLogin(rawIdentifier);
        if (fsBossUser?.codeSecret && timingSafeEqualSecret(fsBossUser.codeSecret, secretCode)) {
          validSecret = true;
        }
      }
    }

    if (!user || !validSecret) {
      handleInvalidCodeLogin();
      return;
    }

    if (user.suspended && !isBossCandidate) {
      res.status(403).json({
        error: 'Ce compte est bloqué par la sécurité NAYOpro. Contactez le support NAYOpro.',
      });
      return;
    }
    if (isBossCandidate) {
      if (!rawIdentifier.includes('@')) {
        res.status(401).json({
          error: 'Identifiant ou code incorrect.',
        });
        return;
      }
      user.suspended = false;
      unblockBossEverywhere({ ip, rawIdentifier, dbState: db });
    }

    codeLoginFailures.delete(lockKey);
    clearCodeLoginFailuresForUser({ rawIdentifier, user });
    user.lastActiveAt = new Date().toISOString();
    user.warned55At = null;
    saveDatabase();
    void syncAuthLookupForUser(user).catch((err) => {
      console.warn(`[auth_lookup] Échec sync login userId=${user.id}:`, err instanceof Error ? err.message : String(err));
    });

    if (isBossCandidate) {
      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user,
        loginFlow: 'code',
        channelRaw: req.body?.channel,
      });
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.json(challengePayload);
      return;
    }

    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.json({ token, user: sanitizeUser(user), provider });
  });

  app.post('/api/auth/forgot-secret-code', (req, res) => {
    const ip = getClientIp(req);
    const phone = sanitizeText(req.body?.phone, 40);
    const normalizedPhone = normalizeKinshasaPhone(phone);
    const rateKey = `forgot-secret:${ip}:${normalizedPhone || 'empty'}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives de réinitialisation. Patientez quelques minutes.' });
      return;
    }

    const verificationToken = sanitizeText(req.body?.verificationToken, 100);
    if (normalizedPhone.length < 9) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Numéro WhatsApp invalide.' });
      return;
    }

    const hasLiveGateway = Boolean(process.env.WHATSAPP_API_TOKEN?.trim());
    const allowSandboxPreview =
      process.env.NODE_ENV !== 'production' &&
      process.env.ENABLE_WHATSAPP_SANDBOX_PREVIEW?.trim().toLowerCase() === 'true';
    if (!hasLiveGateway && !allowSandboxPreview) {
      res.status(503).json({
        error: 'Réinitialisation automatique indisponible (passerelle WhatsApp non configurée). Contactez le support.',
      });
      return;
    }

    const db = getDb();
    const user = db.users.find(
      (u) => u.role !== 'ADMIN' && !u.inactiveCleanedAt && normalizeKinshasaPhone(u.phone) === normalizedPhone
    );
    if (!user) {
      recordAuthFailure(rateKey);
      res.status(404).json({ error: 'Aucun compte associé à ce numéro WhatsApp.' });
      return;
    }

    if (!verificationToken) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Vérification OTP WhatsApp obligatoire avant réinitialisation.' });
      return;
    }
    const vt = verifiedWhatsappTokens.get(verificationToken);
    if (!vt || Date.now() > vt.expiresAt || vt.normalizedPhone !== normalizedPhone) {
      recordAuthFailure(rateKey);
      res.status(400).json({ error: 'Vérification WhatsApp invalide ou expirée.' });
      return;
    }
    verifiedWhatsappTokens.delete(verificationToken);
    clearAuthFailures(rateKey);

    const requestedCode = sanitizeText(req.body?.newSecretCode, 10).replace(/\s+/g, '');
    const newSecretCode = /^\d{4}$/.test(requestedCode)
      ? requestedCode
      : String(crypto.randomInt(1000, 10000));
    user.secretCodeHash = hashPassword(newSecretCode);
    user.passwordHash = user.secretCodeHash;
    user.secretCodeEnc = encryptSecretCode(newSecretCode);
    user.hasSecretCode = true;
    user.lastActiveAt = new Date().toISOString();
    invalidateUserSessions(user);
    const matUpper = (user.matricule || '').toUpperCase();
    const jobMatUpper = (user.jobMatricule || '').toUpperCase();
    for (const key of codeLoginFailures.keys()) {
      if ((matUpper && key.endsWith(`:${matUpper}`)) || (jobMatUpper && key.endsWith(`:${jobMatUpper}`))) {
        codeLoginFailures.delete(key);
      }
    }
    saveDatabase();
    void syncAuthLookupForUser(user).catch((err) => {
      console.warn(`[auth_lookup] Échec sync reset userId=${user.id}:`, err instanceof Error ? err.message : String(err));
    });

    res.json({
      ok: true,
      matricule: user.matricule || user.jobMatricule || '',
      ...(allowSandboxPreview && !hasLiveGateway ? { newSecretCode } : {}),
      message: hasLiveGateway
        ? `Votre nouveau Code Secret à 4 chiffres a été envoyé sur votre WhatsApp (${user.phone}).`
        : `Mode Aperçu Local : nouveau Code Secret généré pour ${user.matricule} (${newSecretCode}).`,
    });
  });

  // LOCALISATION AUTO-GPS & BOUTON "JE SUIS DISPO MAINTENANT"
  app.post('/api/location/ping', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    const currentProvince = sanitizeText(req.body?.currentProvince, 60) || user.currentProvince || user.province || 'Kinshasa';
    const currentCommune = sanitizeText(req.body?.currentCommune, 60) || user.currentCommune || user.commune;
    const rawLat = Number(req.body?.gpsLat);
    const rawLng = Number(req.body?.gpsLng);
    const hasCoords = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180;

    user.currentProvince = currentProvince;
    user.currentCommune = currentCommune;
    if (hasCoords) {
      user.gpsLat = Number(rawLat.toFixed(5));
      user.gpsLng = Number(rawLng.toFixed(5));
    }
    user.lastActiveAt = new Date().toISOString();

    let provider: ExpertProfile | null = null;
    if (user.providerId) {
      provider = db.providers.find((p) => p.id === user.providerId) || null;
      if (provider) {
        provider.currentProvince = currentProvince;
        provider.currentCommune = currentCommune;
        if (hasCoords) {
          provider.gpsLat = Number(rawLat.toFixed(5));
          provider.gpsLng = Number(rawLng.toFixed(5));
        }
      }
    }
    saveDatabase();
    res.json({ user: sanitizeUser(user), provider });
  });

  app.post('/api/provider/dispo', requireAuth, requireRole('PRESTATAIRE', 'ENTREPRISE'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    const provider = db.providers.find((p) => p.id === user?.providerId);
    if (!provider) {
      res.status(404).json({ error: 'Profil prestataire introuvable.' });
      return;
    }

    const dispoNow = Boolean(req.body?.dispoNow);
    const currentProvince = sanitizeText(req.body?.currentProvince, 60) || provider.currentProvince || provider.province || 'Kinshasa';
    const currentCommune = sanitizeText(req.body?.currentCommune, 60) || provider.currentCommune || provider.commune;
    const dispoMetier = sanitizeText(req.body?.dispoMetier, 100) || provider.profession;
    const durationRaw = sanitizeText(req.body?.duration, 20) || '3h';
    let durationMs = 3 * 3600000;
    if (durationRaw === '1h') durationMs = 3600000;
    else if (durationRaw === 'today' || durationRaw === '12h') durationMs = 12 * 3600000;

    provider.dispoNow = dispoNow;
    provider.dispoMetier = dispoMetier;
    provider.currentProvince = currentProvince;
    provider.currentCommune = currentCommune;
    provider.dispoUntil = dispoNow ? new Date(Date.now() + durationMs).toISOString() : null;
    provider.availability = dispoNow ? 'Disponible' : 'Occupé';
    if (typeof req.body?.canTravel === 'boolean') provider.canTravel = req.body.canTravel;
    if (typeof req.body?.deliveryToday === 'boolean') provider.deliveryToday = req.body.deliveryToday;
    if (typeof req.body?.stockCommune === 'string') provider.stockCommune = sanitizeText(req.body.stockCommune, 60);
    if (typeof req.body?.stockQuantityLabel === 'string') provider.stockQuantityLabel = sanitizeText(req.body.stockQuantityLabel, 100);

    if (user) {
      user.currentProvince = currentProvince;
      user.currentCommune = currentCommune;
    }

    saveDatabase();
    res.json({ provider });
  });

  // RECHERCHE INTELLIGENTE À 3 NIVEAUX (JAMAIS VIDE)
  app.get('/api/search/smart', (req, res) => {
    const db = getDb();
    const qRaw = sanitizeText(req.query.q, 100);
    const q = normalizeSearchStr(qRaw);
    const province = sanitizeText(req.query.province, 60) || 'Kinshasa';
    const commune = sanitizeText(req.query.commune, 60);
    const category = sanitizeText(req.query.category, 60);
    const typeFilter = sanitizeText(req.query.type, 20).toUpperCase();
    const userLat = Number(req.query.userLat);
    const userLng = Number(req.query.userLng);
    const origin =
      Number.isFinite(userLat) && Number.isFinite(userLng)
        ? { lat: userLat, lng: userLng }
        : getCommuneCoords(commune || undefined, province !== 'all' ? province : 'Kinshasa');

    const activeProviders = db.providers.filter((p) => p.subscriptionStatus === 'ACTIF');
    const sellerMaterialsMap = new Map<string, string>();
    for (const mat of db.materials) {
      const prev = sellerMaterialsMap.get(mat.sellerId) || '';
      sellerMaterialsMap.set(mat.sellerId, `${prev} ${mat.name} ${mat.category} ${mat.description}`);
    }

    const matchesQueryAndCat = (p: ExpertProfile): boolean => {
      if (typeFilter && ['EXPERT', 'VENDEUR', 'ENTREPRISE'].includes(typeFilter) && p.accountCategory !== typeFilter) {
        return false;
      }
      if (category && category !== 'all' && p.departmentId !== category) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeSearchStr(
        [
          p.name,
          p.profession,
          p.dispoMetier || '',
          p.description,
          p.commune,
          p.currentCommune || '',
          ...(p.servicesList || []),
          ...(p.productsSummary || []),
          sellerMaterialsMap.get(p.id) || '',
        ].join(' ')
      );
      return q.split(/\s+/).every((tok) => haystack.includes(tok));
    };

    const filtered = activeProviders.filter(matchesQueryAndCat);
    const neighbors = commune && commune !== 'all' ? getNeighboringCommunes(commune, province) : [];
    const neighborSet = new Set(neighbors.map((n) => n.toLowerCase()));

    const scoreProvider = (p: ExpertProfile) => {
      const coords = getProviderCoords(p);
      const distanceKm = Math.round(haversineDistanceKm(origin, coords) * 10) / 10;
      const etaMinutes = estimateDrivingMinutes(distanceKm);
      const effProvince = p.currentProvince || p.province || 'Kinshasa';
      const effCommune = p.currentCommune || p.commune;
      const sameCommune = Boolean(commune && commune !== 'all' && effCommune.toLowerCase() === commune.toLowerCase());
      return {
        provider: sanitizePublicProvider(p),
        distanceKm,
        etaMinutes,
        sameCommune,
        effProvince,
        effCommune,
      };
    };

    const sortBucket = (a: ReturnType<typeof scoreProvider>, b: ReturnType<typeof scoreProvider>) => {
      const aDispoHere = (a.sameCommune && a.provider.dispoNow) ? 1 : 0;
      const bDispoHere = (b.sameCommune && b.provider.dispoNow) ? 1 : 0;
      if (aDispoHere !== bDispoHere) return bDispoHere - aDispoHere;
      const aDispo = a.provider.dispoNow ? 1 : 0;
      const bDispo = b.provider.dispoNow ? 1 : 0;
      if (aDispo !== bDispo) return bDispo - aDispo;
      if (a.distanceKm !== b.distanceKm) return a.distanceKm - b.distanceKm;
      return b.provider.rating - a.provider.rating;
    };

    const scored = filtered.map(scoreProvider);
    const level1: typeof scored = [];
    const level2: typeof scored = [];
    const level3: typeof scored = [];

    for (const item of scored) {
      const sameProv = province === 'all' || item.effProvince.toLowerCase() === province.toLowerCase();
      if (commune && commune !== 'all') {
        if (sameProv && item.effCommune.toLowerCase() === commune.toLowerCase()) {
          level1.push(item);
        } else if (sameProv && neighborSet.has(item.effCommune.toLowerCase())) {
          level2.push(item);
        } else if (sameProv || item.provider.canTravel) {
          level3.push(item);
        }
      } else if (sameProv) {
        level1.push(item);
      } else if (item.provider.canTravel) {
        level3.push(item);
      }
    }

    level1.sort(sortBucket);
    level2.sort(sortBucket);
    level3.sort(sortBucket);

    res.json({
      level1,
      level2,
      level3,
      neighborsChecked: neighbors,
      totalFound: level1.length + level2.length + level3.length,
    });
  });

  app.patch('/api/client/profile', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (typeof req.body?.quartier === 'string') {
      user.quartier = sanitizeText(req.body.quartier, 80);
    }
    if (typeof req.body?.province === 'string' && req.body.province.trim()) {
      user.province = sanitizeText(req.body.province, 60);
    }
    if (typeof req.body?.commune === 'string' && req.body.commune.trim()) {
      user.commune = sanitizeText(req.body.commune, 60);
    }
    if (typeof req.body?.gpsLat === 'number' && typeof req.body?.gpsLng === 'number') {
      const lat = req.body.gpsLat;
      const lng = req.body.gpsLng;
      if (Number.isFinite(lat) && lat >= -90 && lat <= 90 && Number.isFinite(lng) && lng >= -180 && lng <= 180) {
        user.gpsLat = Number(lat.toFixed(5));
        user.gpsLng = Number(lng.toFixed(5));
      }
    }
    if (req.body?.photoAuthenticity?.isAiSuspected === true || req.body?.logoAuthenticity?.isAiSuspected === true) {
      res.status(400).json({ error: AI_PHOTO_REJECT_MESSAGE });
      return;
    }
    const avatarDataUrl =
      isSafeRemoteMediaUrl(req.body?.avatarDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.avatarDataUrl);
    if (avatarDataUrl) {
      user.avatarDataUrl = avatarDataUrl;
      if (user.providerId) {
        const prov = db.providers.find((p) => p.id === user.providerId);
        if (prov) {
          prov.avatarDataUrl = avatarDataUrl;
          prov.photoUrl = avatarDataUrl;
        }
      }
    }
    const companyLogoDataUrl =
      isSafeRemoteMediaUrl(req.body?.companyLogoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.companyLogoDataUrl);
    if (companyLogoDataUrl) {
      user.companyLogoDataUrl = companyLogoDataUrl;
      if (user.providerId) {
        const prov = db.providers.find((p) => p.id === user.providerId);
        if (prov) {
          prov.companyLogoDataUrl = companyLogoDataUrl;
          if (!prov.avatarDataUrl) prov.avatarDataUrl = companyLogoDataUrl;
          if (!prov.photoUrl) prov.photoUrl = companyLogoDataUrl;
        }
      }
    }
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
            u.id !== user.id &&
            u.role !== 'ADMIN' &&
            !u.inactiveCleanedAt &&
            (!user.linkedPersonId || u.linkedPersonId !== user.linkedPersonId) &&
            (!user.providerId || u.providerId !== user.providerId) &&
            normalizePhoneDigits(u.phone).slice(-9) === norm.slice(-9)
        );
        if (conflict) {
          res.status(409).json({ error: 'Ce numéro de téléphone est déjà attribué à un autre compte.' });
          return;
        }
      }
      user.phone = canonical;
      updatedPhoneRaw = canonical;
      if (user.providerId) {
        const prov = db.providers.find((p) => p.id === user.providerId);
        if (prov) {
          prov.phone = canonical;
          prov.whatsapp = canonical;
        }
      }
    }
    syncLinkedClientExpertRecords(db, {
      userId: user.id,
      providerId: user.providerId,
      ...(updatedPhoneRaw !== null
        ? updatedPhoneRaw
          ? { forcePhone: updatedPhoneRaw }
          : { clearPhone: true }
        : {}),
    });
    const linkedProvider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    saveDatabase();
    res.json({ user: sanitizeUser(user), ...(linkedProvider ? { provider: linkedProvider } : {}) });
  });

  // ÉTAPE 2 OBLIGATOIRE : Un Client inscrit peut devenir Expert, Vendeur Marché ou Entreprise
  // POINT A + CONDITION 2 : vérifier si un profil Expert/Pro existe déjà pour cette personne
  app.get('/api/client/existing-provider', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }
    const targetCategory = sanitizeText(typeof req.query?.category === 'string' ? req.query.category : '', 20).toUpperCase() || undefined;
    const found = findExistingLinkedProviderForClient(db, user, { targetCategory });
    const roles = Array.from(
      new Set([
        'CLIENT',
        ...(Array.isArray(user.roles) ? user.roles : []),
        ...(found.match ? [found.match.accountCategory || 'EXPERT'] : []),
      ])
    );
    res.json({
      exists: Boolean(found.match),
      matchReason: found.matchReason,
      provider: found.match || null,
      conflict: found.conflict,
      conflictReason: found.conflictReason,
      conflictingProvider: found.conflictingProvider
        ? { id: found.conflictingProvider.id, matricule: found.conflictingProvider.matricule, name: found.conflictingProvider.name }
        : null,
      roles,
    });
  });

  app.post('/api/auth/fix-incomplete-phone', requireAuth, async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (user.role === 'ADMIN') {
      res.status(403).json({ error: 'Opération réservée aux comptes membres.' });
      return;
    }

    const currentAudit = classifyPhoneForAudit(user.phone);
    const isAbnormalByLookup = user.phoneStatus === 'ABNORMAL_243';
    if (currentAudit.classification !== 'ABNORMAL_243' && !isAbnormalByLookup) {
      res.status(400).json({ error: 'Votre numéro actuel ne nécessite pas de correction.' });
      return;
    }

    const oldDigitsLen = currentAudit.digitsLength > 0
      ? currentAudit.digitsLength
      : (user.phoneDigitsLength || 0);

    const rawPhone = sanitizeText(req.body?.phone, 40);
    const phoneCheck = validateStrictPhone(rawPhone, {
      required: true,
      countryCode: 'CD',
      dialCode: '+243',
    });
    if (!phoneCheck.ok) {
      res.status(400).json({ error: phoneCheck.error });
      return;
    }

    // Vérifier unicité dans la base locale serveur
    const localConflict = db.users.find(
      (u) =>
        u.id !== user.id &&
        u.role !== 'ADMIN' &&
        !u.inactiveCleanedAt &&
        u.phone &&
        normalizeKinshasaPhone(u.phone) === phoneCheck.normalized
    );
    if (localConflict) {
      res.status(409).json({ error: 'Ce numéro de téléphone est déjà attribué à un autre compte.' });
      return;
    }

    // Vérifier unicité dans Firestore auth_lookup (lecture ciblée publique, 0 secret lu)
    const remoteOwner = await checkAuthLookupPhoneOwner(phoneCheck.canonical);
    if (remoteOwner.exists && remoteOwner.userId && remoteOwner.userId !== user.id) {
      res.status(409).json({ error: 'Ce numéro de téléphone est déjà attribué à un autre compte.' });
      return;
    }

    const oldPhone = user.phone || '';
    // Remplacement strict de ph_ uniquement (ne touche ni em_ ni mt_)
    const fsSync = await replaceUserPhAuthLookup({
      user,
      oldPhone,
      newPhone: phoneCheck.canonical,
    });

    const nowIso = new Date().toISOString();
    let linkedProvider: ExpertProfile | null = user.providerId
      ? (db.providers.find((p) => p.id === user.providerId) || null)
      : null;

    if (!Array.isArray(db.pendingPhoneFixes)) db.pendingPhoneFixes = [];
    db.pendingPhoneFixes = db.pendingPhoneFixes.filter((item) => item.userId !== user.id);

    let durableQueueStatus: { ok: boolean; status: string } | null = null;
    if (fsSync.ok) {
      // Firestore synchronisé immédiatement : la correction est réellement effective
      user.phone = phoneCheck.canonical;
      user.phoneStatus = 'OK';
      user.phoneDigitsLength = phoneCheck.normalized.length;
      user.pendingPhoneFix = false;
      if (linkedProvider) {
        linkedProvider.phone = phoneCheck.canonical;
        linkedProvider.whatsapp = phoneCheck.canonical;
      }
      syncLinkedClientExpertRecords(db, {
        userId: user.id,
        providerId: user.providerId,
        forcePhone: phoneCheck.canonical,
      });
    } else if (fsSync.newPhLookupId) {
      // Persistance durable dans Firestore (collection admin-only corrections_telephone_attente)
      const fixId = `pfix-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
      durableQueueStatus = await writePendingPhoneFixToFirestore({
        id: fixId,
        userId: user.id,
        matricule: user.matricule || 'NAYO-CL',
        oldPhLookupId: fsSync.oldPhLookupId,
        newPhLookupId: fsSync.newPhLookupId,
        oldDigitsLength: oldDigitsLen,
        newDigitsLength: phoneCheck.normalized.length,
        newPhoneCanonical: phoneCheck.canonical,
      });
      if (!durableQueueStatus.ok) {
        res.status(503).json({
          error: 'Service temporairement indisponible pour enregistrer la demande. Réessayez dans quelques instants.',
          queueStatus: durableQueueStatus.status,
        });
        return;
      }
      // On ne prétend PAS que le numéro est actif avant l'APPLIQUER Admin
      user.pendingPhoneFix = true;
      db.pendingPhoneFixes.unshift({
        id: fixId,
        userId: user.id,
        matricule: user.matricule || 'NAYO-CL',
        oldPhLookupId: fsSync.oldPhLookupId,
        newPhLookupId: fsSync.newPhLookupId,
        oldDigitsLength: oldDigitsLen,
        newDigitsLength: phoneCheck.normalized.length,
        newPhoneCanonical: phoneCheck.canonical,
        providerId: linkedProvider?.id,
        accountCategory: linkedProvider?.accountCategory,
        requestedAt: nowIso,
        firestoreSynced: false,
        firestoreStatus: durableQueueStatus.status,
      });
      if (db.pendingPhoneFixes.length > 200) {
        db.pendingPhoneFixes = db.pendingPhoneFixes.slice(0, 200);
      }
    }

    addAdminLog(
      fsSync.ok ? 'Correction Téléphone Incomplet' : 'Demande Correction Téléphone (en attente)',
      `${user.matricule || user.id} (${maskPhoneForDisplay(oldPhone)} → ${maskPhoneForDisplay(phoneCheck.canonical)}) · auth_lookup=${fsSync.status}${durableQueueStatus ? ` · queue=${durableQueueStatus.status}` : ''}`
    );
    recordTraceability({
      category: 'MODERATION',
      actorUserId: user.id,
      actorName: user.name,
      actorMatricule: user.matricule,
      summary: `Correction numéro incomplet (${oldDigitsLen} → ${phoneCheck.normalized.length} chiffres, ph_ ${fsSync.ok ? 'synchronisé' : 'en attente validation Admin'}).`,
      refCode: user.matricule,
    });
    saveDatabase();

    res.json({
      ok: true,
      user: sanitizeUser(user),
      provider: linkedProvider,
      firestoreLookupSync: fsSync,
      durableQueue: durableQueueStatus,
      pendingAdminSync: !fsSync.ok,
    });
  });

  app.post('/api/client/upgrade', requireAuth, requireRole('CLIENT'), async (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Action désactivée en mode Aperçu Client.' });
      return;
    }
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte Client introuvable.' });
      return;
    }
    if (user.role !== 'CLIENT') {
      res.status(400).json({ error: 'Votre compte possède déjà un profil professionnel ou administrateur.' });
      return;
    }

    if (req.body?.conditionsAccepted === false) {
      res.status(400).json({ error: "Veuillez accepter les Conditions NAYOpro pour passer au compte professionnel." });
      return;
    }
    const targetRaw = sanitizeText(req.body?.targetType, 20).toUpperCase();
    if (targetRaw !== 'EXPERT' && targetRaw !== 'VENDEUR' && targetRaw !== 'FOURNISSEUR' && targetRaw !== 'ENTREPRISE') {
      res.status(400).json({ error: 'Type de compte invalide (EXPERT, VENDEUR, FOURNISSEUR ou ENTREPRISE).' });
      return;
    }
    const r32Bundle = await resolveAuthoritativeR32Bundle(db);
    const upgradeAllowed = isRegistrationRoleAllowed(r32Bundle.inscriptions_config, targetRaw);
    if (!upgradeAllowed.allowed) {
      res.status(403).json({
        error: upgradeAllowed.message,
        registrationsClosed: true,
      });
      return;
    }
    const accountCategory: AccountCategory = targetRaw as AccountCategory;
    const nextRole: UserRole = accountCategory === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
    const prefix: MatriculePrefix =
      accountCategory === 'ENTREPRISE'
        ? 'EN'
        : accountCategory === 'VENDEUR'
          ? 'VD'
          : accountCategory === 'FOURNISSEUR'
            ? 'FO'
            : 'EX';

    const displayName = sanitizeText(req.body?.name, 100) || user.name;
    const province = sanitizeText(req.body?.province, 60) || user.province || 'Kinshasa';
    const commune = sanitizeText(req.body?.commune, 60) || user.commune;
    const quartier = sanitizeText(req.body?.quartier, 80);
    const profession =
      sanitizeText(req.body?.profession, 100) ||
      (accountCategory === 'ENTREPRISE'
        ? 'Entreprise de Services'
        : accountCategory === 'FOURNISSEUR'
          ? 'Fournisseur Grossiste'
          : accountCategory === 'VENDEUR'
            ? 'Vendeur Matériaux'
            : 'Expert Indépendant');

    if (!profession || !province || !commune) {
      res.status(400).json({ error: 'Veuillez renseigner votre métier/activité, Province et Ville / Commune.' });
      return;
    }

    const departmentId = sanitizeText(req.body?.departmentId, 60) || inferDepartmentId(profession, db.departments);
    const description =
      sanitizeText(req.body?.description, 800) ||
      `${accountCategory === 'ENTREPRISE' ? 'Entreprise' : accountCategory === 'VENDEUR' ? 'Vendeur' : 'Expert'} actif sur NAYOpro (${province} · ${commune}).`;
    const priceInput = sanitizeText(req.body?.priceLabel, 60);
    const numericPrice = Number(req.body?.priceCdf);
    const rawLat = Number(req.body?.gpsLat);
    const rawLng = Number(req.body?.gpsLng);
    const gpsLat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? Number(rawLat.toFixed(5)) : null;
    const gpsLng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? Number(rawLng.toFixed(5)) : null;
    const zonesRaw = Array.isArray(req.body?.zones) ? req.body.zones : [commune];
    const zones = zonesRaw.map((z: unknown) => sanitizeText(z, 40)).filter(Boolean);

    const now = new Date().toISOString();
    if (
      isAttachmentOverSizeLimit(req.body?.idDocPhotoUrl) ||
      isAttachmentOverSizeLimit(req.body?.diplomaDocUrl) ||
      isAttachmentOverSizeLimit(req.body?.avatarDataUrl) ||
      isAttachmentOverSizeLimit(req.body?.companyLogoDataUrl)
    ) {
      res.status(400).json({ error: 'Photo trop lourde (max 10 Mo). Compressez ou choisissez une photo plus légère.' });
      return;
    }
    // POINT A + CONDITION 2 : NE JAMAIS créer un nouveau matricule EX si la personne en a déjà un
    const existingCheck = findExistingLinkedProviderForClient(db, user, {
      targetName: displayName,
      targetCategory: accountCategory,
    });
    if (existingCheck.match) {
      const existing = existingCheck.match;
      user.role = existing.accountType === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE';
      user.providerId = existing.id;
      user.companyId = existing.accountCategory === 'ENTREPRISE' ? existing.id : user.companyId;
      if (!user.secondaryMatricules) user.secondaryMatricules = [];
      if (user.matricule && user.matricule !== existing.matricule && !user.secondaryMatricules.includes(user.matricule)) {
        user.secondaryMatricules.push(user.matricule);
      }
      user.roles = Array.from(new Set(['CLIENT', ...(Array.isArray(user.roles) ? user.roles : []), existing.accountCategory || accountCategory]));
      syncLinkedClientExpertRecords(db, { userId: user.id, providerId: existing.id });
      saveDatabase();
      const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
      res.status(200).json({
        token,
        user: sanitizeUser(user),
        provider: existing,
        reusedExisting: true,
        matchReason: existingCheck.matchReason,
        message: `Profil existant retrouvé (${existing.matricule || existing.id}) — bascule effectuée sans créer de doublon.`,
      });
      return;
    }
    if (existingCheck.conflict) {
      addAdminLog(
        'Conflit téléphone partagé (anti-doublon)',
        `${user.name} (${user.matricule || user.id}) — ${existingCheck.conflictReason}`
      );
      saveDatabase();
      res.status(409).json({
        error: existingCheck.conflictReason || 'Ce numéro est déjà associé à un autre profil. Validation manuelle Administrateur requise.',
        code: 'PHONE_SHARED_DIFFERENT_NAME',
        conflictingMatricule: existingCheck.conflictingProvider?.matricule || null,
      });
      return;
    }

    const matricule = await allocateUniqueMatriculeOnline(prefix, db);
    const providerId = `${
      accountCategory === 'ENTREPRISE' ? 'comp' : accountCategory === 'VENDEUR' ? 'ven' : 'exp'
    }-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;

    const idDocTypeRaw = sanitizeText(req.body?.idDocType, 40).toUpperCase() as IdentityDocumentType;
    const idDocType: IdentityDocumentType = VALID_ID_DOC_TYPES.includes(idDocTypeRaw)
      ? idDocTypeRaw
      : 'CARTE_ELECTEUR';
    const idDocPhotoUrl = isSafeAttachmentDataUrl(req.body?.idDocPhotoUrl) || isSafeRemoteMediaUrl(req.body?.idDocPhotoUrl);
    const diplomaDocUrl = isSafeAttachmentDataUrl(req.body?.diplomaDocUrl) || isSafeRemoteMediaUrl(req.body?.diplomaDocUrl);
    const upgradeAvatarUrl =
      isSafeRemoteMediaUrl(req.body?.avatarDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.avatarDataUrl) ||
      user.avatarDataUrl;
    const upgradeLogoUrl =
      isSafeRemoteMediaUrl(req.body?.companyLogoDataUrl) ||
      isSafeAttachmentDataUrl(req.body?.companyLogoDataUrl) ||
      user.companyLogoDataUrl;
    if (req.body?.avatarAuthenticity?.isAiSuspected === true || req.body?.logoAuthenticity?.isAiSuspected === true) {
      res.status(400).json({ error: AI_PHOTO_REJECT_MESSAGE });
      return;
    }
    if (accountCategory === 'ENTREPRISE' && !upgradeLogoUrl) {
      res.status(400).json({ error: "Le logo de l'entreprise est obligatoire pour finaliser le profil ENTREPRISE." });
      return;
    }
    if (accountCategory === 'FOURNISSEUR' && !upgradeAvatarUrl) {
      res.status(400).json({ error: 'Votre photo personnelle est obligatoire pour finaliser le profil FOURNISSEUR.' });
      return;
    }
    if (accountCategory === 'VENDEUR' && !upgradeAvatarUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour finaliser le profil VENDEUR.' });
      return;
    }
    if (accountCategory === 'EXPERT' && !upgradeAvatarUrl) {
      res.status(400).json({ error: 'Votre photo de profil est obligatoire pour finaliser le profil EXPERT.' });
      return;
    }
    const clientAuthVerdict = req.body?.documentAuthenticity as DocumentAuthenticityResult | undefined;
    if (idDocPhotoUrl && clientAuthVerdict?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
      res.status(400).json({
        error: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
      });
      return;
    }
    const diplomaAuthentic = Boolean(
      accountCategory === 'EXPERT' &&
        diplomaDocUrl &&
        req.body?.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE'
    );

    const provider: ExpertProfile = {
      id: providerId,
      userId: user.id,
      accountType: nextRole,
      accountCategory,
      matricule,
      name: displayName,
      profession,
      departmentId,
      province,
      commune,
      quartier: quartier || undefined,
      gpsLat,
      gpsLng,
      zones: zones.length > 0 ? zones : [commune],
      phone: user.phone,
      email: '',
      priceCdf: Number.isFinite(numericPrice) && numericPrice > 0 ? numericPrice : null,
      priceLabel:
        priceInput ||
        (Number.isFinite(numericPrice) && numericPrice > 0
          ? `${numericPrice.toLocaleString('fr-FR')} CDF`
          : 'Prix sur devis'),
      description,
      // Règle 33 : personne n'obtient le badge vérifié automatiquement lors de la mise à niveau
      verified: false,
      idVerified: false,
      verificationTier: 'NIVEAU_1',
      idDocumentDataUrl: idDocPhotoUrl || undefined,
      regulatedCertDataUrl: diplomaDocUrl || undefined,
      availability: 'Disponible',
      rating: 0,
      reviewCount: 0,
      viewsCount: 0,
      requestsCount: 0,
      declaredRevenueCdf: 0,
      avatarKey: accountCategory === 'EXPERT' ? 'plombier' : 'entreprise',
      avatarDataUrl: accountCategory === 'ENTREPRISE' ? upgradeLogoUrl || upgradeAvatarUrl : upgradeAvatarUrl,
      photoUrl: accountCategory === 'ENTREPRISE' ? upgradeLogoUrl || upgradeAvatarUrl : upgradeAvatarUrl,
      companyLogoDataUrl: upgradeLogoUrl || (accountCategory === 'ENTREPRISE' ? upgradeAvatarUrl : undefined),
      activities:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.activities, 200)
          ? sanitizeText(req.body?.activities, 200)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      servicesList:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.servicesList, 200)
          ? sanitizeText(req.body?.servicesList, 200)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      productsSummary:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.productsSummary, 200)
          ? sanitizeText(req.body?.productsSummary, 200)
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
      commercialOffers:
        accountCategory === 'ENTREPRISE' && sanitizeText(req.body?.commercialOffer, 200)
          ? [sanitizeText(req.body?.commercialOffer, 200)]
          : [],
      realizations: [],
      subscriptionStatus: 'EN ATTENTE',
      subscriptionStartAt: null,
      subscriptionEndAt: null,
      createdAt: now,
    };

    db.providers.unshift(provider);
    if (idDocPhotoUrl) {
      db.identityVerifications.unshift({
        id: `idv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        userId: user.id,
        providerId: provider.id,
        matricule,
        fullName: displayName,
        phone: user.phone,
        accountType: accountCategory,
        province,
        commune,
        addressExact: quartier || commune,
        idDocType,
        idDocPhotoUrl,
        diplomaDocUrl: diplomaDocUrl || undefined,
        diplomaAutoVerified: diplomaAuthentic,
        authenticity: clientAuthVerdict || {
          verdict: 'EN_ATTENTE_VERIFICATION_MANUELLE',
          confidence: 0.75,
          message: 'EN ATTENTE VÉRIFICATION MANUELLE',
          signals: ['UPGRADE_UPLOAD'],
          checkedBy: 'CLIENT_HEURISTICS',
          checkedAt: now,
        },
        status: 'EN_ATTENTE',
        submittedAt: now,
        updatedAt: now,
      });
    }
    user.role = nextRole;
    user.name = displayName;
    user.province = province;
    user.commune = commune;
    user.matricule = matricule;
    user.providerId = provider.id;
    user.companyId = accountCategory === 'ENTREPRISE' ? provider.id : undefined;
    if (upgradeAvatarUrl) user.avatarDataUrl = upgradeAvatarUrl;
    if (upgradeLogoUrl) user.companyLogoDataUrl = upgradeLogoUrl;
    else if (accountCategory === 'ENTREPRISE' && upgradeAvatarUrl) user.companyLogoDataUrl = upgradeAvatarUrl;

    saveDatabase();
    await Promise.race([
      syncAuthLookupForUser(user).catch((err) => {
        console.warn(`[auth_lookup] Échec sync upgrade userId=${user.id}:`, err instanceof Error ? err.message : String(err));
      }),
      sleepMs(1000),
    ]);
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.status(201).json({
      token,
      user: sanitizeUser(user),
      provider,
    });
  });

  app.post('/api/client/job-applicant', requireAuth, requireRole('CLIENT'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    if (!user.jobMatricule) {
      user.jobMatricule = generateNextMatricule('CV');
      user.jobStatus = 'EN ATTENTE';
      saveDatabase();
    }
    res.json({
      user: sanitizeUser(user),
      jobMatricule: user.jobMatricule,
      jobStatus: user.jobStatus || 'EN ATTENTE',
    });
  });

  app.post('/api/auth/login', async (req, res) => {
    const ip = getClientIp(req);
    const identifier = sanitizeText(req.body?.identifier || req.body?.email || req.body?.phone || req.body?.matricule, 160);
    const rawUid = sanitizeText(req.body?.uid, 128);
    const loginPhoneNorm = normalizeLoginIdentifierPhone(identifier);
    const normalizedPhone = loginPhoneNorm.lookupPhoneDigits;
    const identifierLower = identifier.trim().toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const isBossPreCheck =
      rawUid === BOSS_UID ||
      identifier.trim() === BOSS_UID ||
      isBossEmail(identifier);
    const rateKey = `login:${ip}:${normalizedPhone || identifierLower || 'empty'}`;
    const limit = isBossPreCheck ? { allowed: true, retryAfterSec: 0 } : checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Trop de tentatives de connexion. Réessayez dans ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const db = getDb();
    let user = db.users.find(
      (u) =>
        !u.inactiveCleanedAt &&
        (matchesUserMatricule(u, identifier) ||
          (normalizedPhone.length >= 8 && u.phone && isSamePhoneNumber(u.phone, identifier)) ||
          (identifier.includes('@') && u.email && u.email.trim().toLowerCase() === identifierLower))
    );
    const isBossCandidate = isBossPreCheck || isBossAccountMatch(db, user, identifier);
    if (!user && isBossCandidate) {
      user = ensureAdminAccount();
    }
    let firestoreVerified = false;
    if (!user && !isBossCandidate) {
      const fsUser = await lookupFirestoreUserForLogin(
        loginPhoneNorm.isPhone ? loginPhoneNorm.canonicalPhone : identifier
      );
      if (fsUser) {
        if (fsUser.suspended) {
          res.status(403).json({
            error: 'Ce compte est bloqué par la sécurité NAYOpro. Contactez le support NAYOpro.',
          });
          return;
        }
        firestoreVerified = Boolean(
          (fsUser.passwordHash && verifyPassword(password, fsUser.passwordHash)) ||
          (fsUser.secretHash && verifyPassword(password, fsUser.secretHash)) ||
          (fsUser.codeSecret && timingSafeEqualSecret(fsUser.codeSecret, password))
        );
        const existingById = db.users.find((u) => u.id === fsUser.id);
        if (existingById) {
          if (fsUser.phoneStatus && !existingById.phone) {
            existingById.phoneStatus = fsUser.phoneStatus;
            if (fsUser.phoneDigitsLength) existingById.phoneDigitsLength = fsUser.phoneDigitsLength;
          }
          user = existingById;
        } else if (firestoreVerified) {
          const nowIso = new Date().toISOString();
          const hasPendingFix = (db.pendingPhoneFixes || []).some(
            (item) => item.userId === fsUser.id && !item.resolvedAt
          );
          const syncedUser: StoredUser = {
            id: fsUser.id,
            role: fsUser.role,
            name: fsUser.name,
            email: fsUser.email,
            phone: fsUser.phone ? (normalizeKinshasaPhone(fsUser.phone).length >= 9 ? `+${normalizeKinshasaPhone(fsUser.phone)}` : fsUser.phone) : '',
            phoneStatus: fsUser.phoneStatus,
            phoneDigitsLength: fsUser.phoneDigitsLength,
            pendingPhoneFix: hasPendingFix || undefined,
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
            matricule: fsUser.matricule,
            suspended: false,
            lastActiveAt: nowIso,
            createdAt: nowIso,
            passwordHash: fsUser.passwordHash || hashPassword(password),
            secretCodeHash: fsUser.secretHash || hashPassword(password),
            secretCodeEnc: /^\d{4}$/.test(password) ? encryptSecretCode(password) : undefined,
            sessionVersion: 1,
          };
          db.users.unshift(syncedUser);
          saveDatabase();
          user = syncedUser;
        }
      }
    }

    if (!user) {
      if (!isBossCandidate) recordAuthFailure(rateKey);
      res.status(401).json({
        error: 'Identifiant ou code incorrect.',
        reason: 'INVALID_CREDENTIALS',
      });
      return;
    }

    let validPass = Boolean(
      firestoreVerified ||
      (user.passwordHash && verifyPassword(password, user.passwordHash)) ||
      (user.secretCodeHash && verifyPassword(password, user.secretCodeHash))
    );
    if (!validPass && isBossCandidate && password.length > 0) {
      const envPass = !db.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
      if (
        (envPass && timingSafeEqualSecret(password, envPass)) ||
        (db.adminCredentialHash && verifyPassword(password, db.adminCredentialHash)) ||
        (/^\d{4}$/.test(password) && db.adminPinHash && verifyPassword(password, db.adminPinHash)) ||
        (/^\d{4}$/.test(password) && user.secretCodeHash && verifyPassword(password, user.secretCodeHash))
      ) {
        validPass = true;
      }
    }

    if (!validPass) {
      if (!isBossCandidate) recordAuthFailure(rateKey);
      res.status(401).json({
        error: 'Identifiant ou code incorrect.',
        reason: 'INVALID_CREDENTIALS',
      });
      return;
    }
    if (user.suspended && !isBossCandidate) {
      res.status(403).json({
        error: 'Ce compte est bloqué par la sécurité NAYOpro. Contactez le support NAYOpro.',
      });
      return;
    }
    if (isBossCandidate) {
      if (!identifier.includes('@')) {
        res.status(401).json({
          error: 'Identifiant ou code incorrect.',
        });
        return;
      }
      user.suspended = false;
      unblockBossEverywhere({ ip, rawIdentifier: identifier, dbState: db });
    }

    clearAuthFailures(rateKey);

    if (isBossCandidate) {
      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user,
        loginFlow: 'password',
        channelRaw: req.body?.channel,
      });
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.json(challengePayload);
      return;
    }

    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.json({ token, user: sanitizeUser(user), provider });
  });

  app.post('/api/auth/demo-session', (req, res) => {
    const isDemoAllowed =
      process.env.NODE_ENV !== 'production' &&
      process.env.ENABLE_DEMO_SESSION?.trim().toLowerCase() === 'true';
    if (!isDemoAllowed) {
      res.status(403).json({ error: 'La connexion de démonstration sans mot de passe est désactivée.' });
      return;
    }
    const persona = sanitizeText(req.body?.persona, 30);
    const db = getDb();
    let targetUserId = '';
    if (persona === 'EXPERT_PENDING') targetUserId = 'usr-exp-p1';
    else if (persona === 'ENTREPRISE_PENDING') targetUserId = 'usr-comp-p1';
    else if (persona === 'PRESTATAIRE') targetUserId = 'usr-exp-1';
    else if (persona === 'VENDEUR') targetUserId = 'usr-ven-1';
    else if (persona === 'ENTREPRISE') targetUserId = 'usr-comp-1';
    else {
      res.status(400).json({ error: 'Profil démo non autorisé.' });
      return;
    }

    const user = db.users.find((u) => u.id === targetUserId && u.role !== 'ADMIN');
    if (!user || user.suspended) {
      res.status(404).json({ error: 'Profil démo indisponible.' });
      return;
    }
    const provider = user.providerId ? db.providers.find((p) => p.id === user.providerId) || null : null;
    const token = signSessionToken(user.id, user.role, getUserSessionVersion(user));
    res.json({ token, user: sanitizeUser(user), provider });
  });

  app.post('/api/auth/admin-claim', async (req, res) => {
    const startedAt = Date.now();
    try {
      const ip = getClientIp(req);
      const rateKey = `admin-claim:${ip}`;
      const limit = checkAuthRateLimit(rateKey);
      if (!limit.allowed) {
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.setHeader('Retry-After', String(limit.retryAfterSec));
        res.status(429).json({ error: 'Trop de tentatives. Réessayez plus tard.' });
        return;
      }

      const db = getDb();
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      if (envPass || db.adminCredentialHash) {
        recordAuthFailure(rateKey);
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(403).json({ error: 'Ce compte est déjà configuré.' });
        return;
      }

      const expectedClaimToken = process.env.ADMIN_CLAIM_TOKEN?.trim();
      const providedClaimToken = sanitizeText(req.body?.claimToken, 200);
      if (process.env.NODE_ENV === 'production' && !expectedClaimToken) {
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(403).json({
          error: 'Initialisation verrouillée en production.',
        });
        return;
      }
      if (expectedClaimToken && (!providedClaimToken || !timingSafeEqualSecret(providedClaimToken, expectedClaimToken))) {
        recordAuthFailure(rateKey);
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(403).json({ error: "Jeton d'initialisation invalide ou manquant." });
        return;
      }

      const submittedPhone = normalizeFounderPhone(req.body?.whatsapp ?? req.body?.phone);
      const expectedPhone = normalizeFounderPhone(getEffectiveFounderPhone(db));
      const phoneValid = Boolean(submittedPhone && expectedPhone && timingSafeEqualSecret(submittedPhone, expectedPhone));
      const password = typeof req.body?.password === 'string' ? req.body.password : '';

      if (!phoneValid || !isStrongAdminPassword(password)) {
        recordAuthFailure(rateKey);
        await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
        res.status(400).json({
          error:
            'Identifiant invalide ou mot de passe trop faible (min. 12 caractères avec majuscules, minuscules, chiffres et symbole).',
        });
        return;
      }

      const hashed = hashPassword(password);
      db.adminCredentialHash = hashed;
      const admin = ensureAdminAccount();
      admin.passwordHash = hashed;
      addAdminLog('Configuration initiale sécurité Admin', admin.phone);
      saveDatabase();
      clearAuthFailures(rateKey);

      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user: admin,
        loginFlow: 'claim',
        channelRaw: req.body?.channel,
      });
      await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.status(201).json(challengePayload);
    } catch (err) {
      console.error('admin-claim error:', err);
      await sleepMs(Math.max(0, ADMIN_LOGIN_MIN_DELAY_MS - (Date.now() - startedAt)));
      res.status(500).json({ error: 'Erreur lors de la configuration Admin.' });
    }
  });

  app.post('/api/auth/admin-login', async (req, res) => {
    const startedAt = Date.now();
    const waitRemainingDelay = async () => {
      const elapsed = Date.now() - startedAt;
      if (elapsed < ADMIN_LOGIN_MIN_DELAY_MS) {
        await sleepMs(ADMIN_LOGIN_MIN_DELAY_MS - elapsed);
      }
    };

    try {
      const ip = getClientIp(req);
      const now = Date.now();
      const db = getDb();
      const rawIdentifier = sanitizeText(req.body?.identifier ?? req.body?.email, 160);
      const rawUid = sanitizeText(req.body?.uid, 128);
      const adminUserInDb = ensureAdminAccount();
      const expectedEmail = getEffectiveFounderEmail(db);

      const identifierMatchesFounder = Boolean(
        (rawIdentifier &&
          rawIdentifier.includes('@') &&
          (isBossEmail(rawIdentifier) || normalizeBossEmail(rawIdentifier) === expectedEmail.toLowerCase())) ||
          rawUid === BOSS_UID ||
          rawIdentifier.trim() === BOSS_UID
      );

      const existingSec = pruneAndGetAdminIpSecurity(db, ip, now);

      if (!identifierMatchesFounder && !isBossWhitelistedIp(ip) && existingSec && existingSec.bannedUntil > now) {
        const retrySec = Math.max(60, Math.ceil((existingSec.bannedUntil - now) / 1000));
        await waitRemainingDelay();
        res.setHeader('Retry-After', String(retrySec));
        res.status(403).json({
          error:
            "Accès bloqué pendant 24 heures suite à plusieurs tentatives échouées. Utilisez « J'ai oublié mon code » (récupération par e-mail + 2FA) pour débloquer immédiatement.",
          bannedUntil: existingSec.bannedUntil,
          blockTier: '24h',
        });
        return;
      }

      if (!identifierMatchesFounder && !isBossWhitelistedIp(ip) && existingSec && existingSec.lockedUntil > now) {
        const nextFailures = (existingSec.failures || ADMIN_LOCKOUT_30M_FAILURES) + 1;
        const whenStr = new Date().toLocaleString('fr-FR');
        if (!db.adminIpSecurity || typeof db.adminIpSecurity !== 'object') {
          db.adminIpSecurity = {};
        }
        if (nextFailures >= ADMIN_IP_BAN_5_FAILURES) {
          const bannedUntil = now + ADMIN_IP_BAN_24H_MS;
          db.adminIpSecurity[ip] = {
            failures: nextFailures,
            lockedUntil: bannedUntil,
            bannedUntil,
            updatedAt: now,
          };
          const country = detectCountryHeaderSync(req);
          const device = formatDeviceLabel(req);
          addAdminLog('Alerte Sécurité : IP bannie 24h (5 échecs Admin)', `IP ${ip} (${country}, ${whenStr})`);
          recordTraceability({
            category: 'BLOCAGE',
            actorName: 'Sécurité Admin NAYOpro',
            actorMatricule: 'ADMIN-SEC',
            summary: `5 tentatives Admin échouées depuis IP ${ip} (${country}) le ${whenStr} -> IP bloquée 24 heures.`,
            refCode: 'ADMIN-BAN-24H',
          });
          emitBossRealtimeAlert({
            type: 'BOSS_5_FAILED',
            severity: 'CRITICAL',
            title: '5 tentatives échouées sur le compte Boss',
            message: `L'adresse IP ${ip} a été bloquée 24h après 5 mots de passe incorrects sur la connexion Boss.`,
            ip,
            country,
            device,
          });
          saveDatabase();
          await waitRemainingDelay();
          res.setHeader('Retry-After', String(Math.ceil(ADMIN_IP_BAN_24H_MS / 1000)));
          res.status(403).json({
            error:
              "Accès bloqué pendant 24 heures suite à 5 tentatives échouées. Utilisez « J'ai oublié mon code » (récupération par e-mail + 2FA) pour débloquer immédiatement.",
            bannedUntil,
            blockTier: '24h',
          });
          return;
        }
        db.adminIpSecurity[ip] = {
          ...existingSec,
          failures: nextFailures,
          updatedAt: now,
        };
        saveDatabase();
        const retrySec = Math.max(60, Math.ceil((existingSec.lockedUntil - now) / 1000));
        await waitRemainingDelay();
        res.setHeader('Retry-After', String(retrySec));
        res.status(429).json({
          error:
            "Accès bloqué pendant 30 minutes suite à plusieurs tentatives échouées. Utilisez « J'ai oublié mon code » (récupération par e-mail + 2FA) si besoin.",
          lockedUntil: existingSec.lockedUntil,
          blockTier: '30m',
        });
        return;
      }

      const recordFailedAttemptAndRespond = async (
        status401Message: string,
        reason: 'INVALID_CREDENTIALS'
      ) => {
        // Compte Boss (Email officiel / UID Fondateur) whitelisté : jamais bloqué même après plusieurs tentatives
        if (identifierMatchesFounder || isBossWhitelistedIp(ip)) {
          const prevSoft = bossSoftFailedLogins.get(ip);
          const nextSoftCount =
            prevSoft && now - prevSoft.updatedAt <= 15 * 60 * 1000 ? prevSoft.count + 1 : 1;
          bossSoftFailedLogins.set(ip, { count: nextSoftCount, updatedAt: now });
          if (nextSoftCount % 5 === 0) {
            emitBossRealtimeAlert({
              type: 'BOSS_5_FAILED',
              severity: 'HIGH',
              title: 'Plusieurs essais sur le compte Boss (compte protégé non bloqué)',
              message: `${nextSoftCount} codes incorrects saisis depuis l'IP ${ip}. Compte Boss maintenu actif grâce à la whitelist Fondateur.`,
              ip,
              country: detectCountryHeaderSync(req),
              device: formatDeviceLabel(req),
            });
          }
          await waitRemainingDelay();
          res.status(401).json({ error: status401Message, reason });
          return;
        }

        if (!db.adminIpSecurity || typeof db.adminIpSecurity !== 'object') {
          db.adminIpSecurity = {};
        }
        const prevFailures =
          existingSec && now - existingSec.updatedAt <= ADMIN_IP_BAN_24H_MS ? existingSec.failures : 0;
        const nextFailures = prevFailures + 1;
        const whenStr = new Date().toLocaleString('fr-FR');

        if (nextFailures >= ADMIN_IP_BAN_5_FAILURES) {
          const bannedUntil = now + ADMIN_IP_BAN_24H_MS;
          db.adminIpSecurity[ip] = {
            failures: nextFailures,
            lockedUntil: bannedUntil,
            bannedUntil,
            updatedAt: now,
          };
          addAdminLog('Alerte Sécurité : IP bannie 24h (5 échecs Admin)', `IP ${ip} (${whenStr})`);
          recordTraceability({
            category: 'BLOCAGE',
            actorName: 'Sécurité Admin NAYOpro',
            actorMatricule: 'ADMIN-SEC',
            summary: `5 tentatives Admin échouées depuis IP ${ip} le ${whenStr} -> IP bloquée 24 heures.`,
            refCode: 'ADMIN-BAN-24H',
          });
          emitBossRealtimeAlert({
            type: 'BOSS_5_FAILED',
            severity: 'CRITICAL',
            title: '5 tentatives échouées sur le compte Boss',
            message: `L'adresse IP ${ip} a été bloquée 24h après 5 mots de passe incorrects sur la connexion Boss.`,
            ip,
            country: detectCountryHeaderSync(req),
            device: formatDeviceLabel(req),
          });
          saveDatabase();
          await waitRemainingDelay();
          res.setHeader('Retry-After', String(Math.ceil(ADMIN_IP_BAN_24H_MS / 1000)));
          res.status(403).json({
            error:
              "Accès bloqué pendant 24 heures suite à 5 tentatives échouées. Utilisez « J'ai oublié mon code » (récupération par e-mail + 2FA) pour débloquer immédiatement.",
            bannedUntil,
            blockTier: '24h',
          });
          return;
        }

        if (nextFailures === ADMIN_LOCKOUT_30M_FAILURES) {
          const lockedUntil = now + ADMIN_LOCKOUT_30M_MS;
          db.adminIpSecurity[ip] = {
            failures: nextFailures,
            lockedUntil,
            bannedUntil: 0,
            updatedAt: now,
          };
          addAdminLog('Alerte Sécurité : 3 échecs connexion Admin', `IP ${ip} — bloqué 30 min (${whenStr})`);
          recordTraceability({
            category: 'BLOCAGE',
            actorName: 'Sécurité Admin NAYOpro',
            actorMatricule: 'ADMIN-SEC',
            summary: `3 tentatives Admin échouées depuis IP ${ip} le ${whenStr} -> accès bloqué 30 minutes.`,
            refCode: 'ADMIN-LOCK-30M',
          });
          saveDatabase();
          await waitRemainingDelay();
          res.setHeader('Retry-After', String(Math.ceil(ADMIN_LOCKOUT_30M_MS / 1000)));
          res.status(429).json({
            error:
              "Accès bloqué pendant 30 minutes suite à 3 essais ratés. Utilisez « J'ai oublié mon code » si besoin.",
            lockedUntil,
            blockTier: '30m',
          });
          return;
        }

        db.adminIpSecurity[ip] = {
          failures: nextFailures,
          lockedUntil: 0,
          bannedUntil: 0,
          updatedAt: now,
        };
        saveDatabase();
        await waitRemainingDelay();
        res.status(401).json({ error: status401Message, reason });
      };

      if (!identifierMatchesFounder) {
        await recordFailedAttemptAndRespond('Identifiants incorrects.', 'INVALID_CREDENTIALS');
        return;
      }

      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const envPass = !db.adminCredentialOverriddenAt ? process.env.ADMIN_PASSCODE?.trim() : '';
      let validPass = false;
      if (password.length > 0) {
        if (envPass && timingSafeEqualSecret(password, envPass)) {
          validPass = true;
        } else if (db.adminCredentialHash && verifyPassword(password, db.adminCredentialHash)) {
          validPass = true;
        } else if (adminUserInDb.passwordHash && verifyPassword(password, adminUserInDb.passwordHash)) {
          validPass = true;
        } else if (/^\d{4}$/.test(password)) {
          if (db.adminPinHash && verifyPassword(password, db.adminPinHash)) validPass = true;
          else if (adminUserInDb.secretCodeHash && verifyPassword(password, adminUserInDb.secretCodeHash)) validPass = true;
        }
      }

      if (!validPass) {
        await recordFailedAttemptAndRespond('Identifiants incorrects.', 'INVALID_CREDENTIALS');
        return;
      }

      bossSoftFailedLogins.delete(ip);
      unblockBossEverywhere({ ip, rawIdentifier, dbState: db });
      const challengePayload = await createAndSendBoss2faChallenge(req, db, {
        user: adminUserInDb,
        loginFlow: 'admin',
        channelRaw: req.body?.channel,
      });

      await waitRemainingDelay();
      if ('blocked' in challengePayload) {
        res.status(503).json({
          error: challengePayload.error,
          emailConfigured: false,
          blocked: true,
        });
        return;
      }
      res.json(challengePayload);
    } catch (err) {
      console.error('admin-login error:', err);
      await waitRemainingDelay();
      res.status(500).json({ error: 'Erreur lors de la vérification serveur.' });
    }
  });

  async function finalizeBossLoginWithDeviceCheck(
    req: Request,
    res: Response,
    methodLabel: string,
    target?: { userId: string; targetRole: UserRole }
  ): Promise<void> {
    const db = getDb();
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const country = geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`;
    const device = formatDeviceLabel(req);
    const uaHash = computeUaHash(req);
    const nowIso = new Date().toISOString();

    bossSoftFailedLogins.delete(ip);
    unblockBossEverywhere({ ip: getClientIp(req), dbState: db });
    whitelistBossIp(ip, db);
    if (!Array.isArray(db.bossKnownDevices)) {
      db.bossKnownDevices = [];
    }
    const existingDevice = db.bossKnownDevices.find(
      (d) => d.country === country && d.ip === ip && d.uaHash === uaHash
    );
    if (!existingDevice && db.bossKnownDevices.length > 0 && !geo.isTest) {
      emitBossRealtimeAlert({
        type: 'BOSS_NEW_DEVICE',
        severity: 'HIGH',
        title: 'Connexion Boss depuis un nouvel appareil / pays / IP',
        message: `Connexion réussie (${methodLabel}) depuis ${geo.displayLabel}, ${device}.`,
        ip,
        country,
        device,
      });
    }
    if (existingDevice) {
      existingDevice.lastSeen = nowIso;
    } else {
      db.bossKnownDevices.unshift({
        ip,
        country,
        uaHash,
        deviceLabel: device,
        firstSeen: nowIso,
        lastSeen: nowIso,
      });
      if (db.bossKnownDevices.length > 50) {
        db.bossKnownDevices = db.bossKnownDevices.slice(0, 50);
      }
    }

    const targetUser =
      (target && target.userId ? db.users.find((u) => u.id === target.userId) : null) ||
      ensureAdminAccount();
    const finalRole: UserRole = target?.targetRole || targetUser.role || 'ADMIN';
    const token = signSessionToken(targetUser.id, finalRole, getUserSessionVersion(targetUser));
    const provider =
      finalRole !== 'ADMIN' && targetUser.providerId
        ? db.providers.find((p) => p.id === targetUser.providerId) || null
        : null;
    addAdminLog(`Connexion Boss sécurisée (${methodLabel})`, `${geo.displayLabel} · ${device}`, targetUser.name, ip);
    saveDatabase();
    res.json({ token, user: sanitizeUser(targetUser), provider });
  }

  app.post('/api/auth/admin-2fa/verify', async (req, res) => {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const rawCode = String(req.body?.code || '').replace(/\D/g, '').trim();
    if (!challengeId || rawCode.length !== 6) {
      res.status(400).json({ error: 'Entrez le code à 6 chiffres reçu.' });
      return;
    }
    pruneExpiredBoss2faChallenges();
    const challenge = bossPending2faChallenges.get(challengeId);
    if (!challenge) {
      res.status(401).json({ error: 'Code expiré ou session de vérification invalide. Reconnectez-vous.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      bossPending2faChallenges.delete(challengeId);
      res.status(401).json({ error: 'Ce code a expiré (10 minutes). Demandez un nouveau code.' });
      return;
    }
    if (!verifyOtpCode(rawCode, challenge.salt, challenge.codeHash)) {
      challenge.attempts += 1;
      if (challenge.attempts >= BOSS_2FA_MAX_ATTEMPTS) {
        bossPending2faChallenges.delete(challengeId);
        const geo = await resolveIpGeoLocation(req);
        emitBossRealtimeAlert({
          type: 'BOSS_5_FAILED',
          severity: 'CRITICAL',
          title: '5 codes 2FA Boss incorrects',
          message: `Défi 2FA annulé après 5 essais incorrects (${geo.displayLabel}).`,
          ip: geo.ip,
          country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
          device: formatDeviceLabel(req),
        });
        res.status(403).json({ error: 'Trop de codes incorrects. Reconnectez-vous depuis le début.' });
        return;
      }
      res.status(401).json({
        error: `Code 2FA incorrect (${BOSS_2FA_MAX_ATTEMPTS - challenge.attempts} essai(s) restant(s)).`,
      });
      return;
    }
    const target = { userId: challenge.userId, targetRole: challenge.targetRole };
    bossPending2faChallenges.delete(challengeId);
    await finalizeBossLoginWithDeviceCheck(
      req,
      res,
      `2FA ${challenge.loginFlow.toUpperCase()} / ${challenge.channel.toUpperCase()}`,
      target
    );
  });

  app.post('/api/auth/admin-2fa/resend', async (req, res) => {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const requestedChannel = normalizeBoss2faChannel(req.body?.channel);
    pruneExpiredBoss2faChallenges();
    const challenge = bossPending2faChallenges.get(challengeId);
    if (!challenge) {
      res.status(401).json({ error: 'Session de vérification expirée. Reconnectez-vous.' });
      return;
    }
    const db = getDb();
    const geo = await resolveIpGeoLocation(req);
    const device = formatDeviceLabel(req);
    const newCode = generate6DigitOtp();
    const newSalt = crypto.randomBytes(16).toString('hex');

    const dispatch = await dispatchBoss2faCode(requestedChannel, newCode, db, {
      purpose: challenge.purpose || 'login',
      geo,
      device,
    });
    if (dispatch.status !== 'sent') {
      bossPending2faChallenges.delete(challengeId);
      res.status(503).json({
        error:
          dispatch.notice ||
          'Email non configuré. Veuillez configurer la passerelle e-mail dans les paramètres.',
        emailConfigured: false,
        canConfigureKey: true,
        blocked: true,
      });
      return;
    }

    challenge.codeHash = hashOtpCode(newCode, newSalt);
    challenge.salt = newSalt;
    challenge.expiresAt = Date.now() + BOSS_2FA_TTL_MS;
    challenge.attempts = 0;
    challenge.ip = geo.ip;
    challenge.country = geo.isTest ? 'TEST' : geo.countryName;
    challenge.city = geo.city;
    challenge.isTest = geo.isTest;
    challenge.channel = 'email';
    const bossEmail = getEffectiveFounderEmail(db);
    res.json({
      ok: true,
      channel: 'email' as const,
      expiresInSec: Math.round(BOSS_2FA_TTL_MS / 1000),
      deliveryStatus: 'sent',
      requesterLocation: geo,
      notice: `Nouveau code envoyé par e-mail (${maskEmailAddress(bossEmail)}), valable 10 minutes.`,
    });
  });

  app.post('/api/auth/admin-2fa/recover', async (req, res) => {
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const now = Date.now();
    const db = getDb();
    const emailInput = String(req.body?.email || '').trim().toLowerCase();
    const answerInput = normalizeRecoveryAnswer(req.body?.answer);
    const existingSec = pruneAndGetAdminIpSecurity(db, ip, now);
    if (!isBossEmail(emailInput) && !isBossWhitelistedIp(ip) && existingSec && existingSec.bannedUntil > now) {
      res.status(403).json({ error: 'Accès bloqué pendant 24 heures suite à trop de tentatives.' });
      return;
    }
    if (!isBossEmail(emailInput)) {
      emitBossRealtimeAlert({
        type: 'RECOVERY_FAILED',
        severity: 'HIGH',
        title: 'Tentative de récupération 2FA avec mauvais email',
        message: `Email saisi non autorisé : ${sanitizeText(emailInput, 80) || '(vide)'}.`,
        ip,
        country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
        device: formatDeviceLabel(req),
      });
      res.status(403).json({ error: 'Accès non autorisé avec cette adresse. Utilisez une autre adresse mail.' });
      return;
    }
    if (!db.boss2faRecoveryAnswerHash) {
      res.status(400).json({
        error: 'Aucune réponse secrète n’est encore enregistrée. Connectez-vous avec 2FA puis configurez-la dans les paramètres.',
      });
      return;
    }
    if (!answerInput || !verifyPassword(answerInput, db.boss2faRecoveryAnswerHash)) {
      emitBossRealtimeAlert({
        type: 'RECOVERY_FAILED',
        severity: 'HIGH',
        title: 'Réponse secrète 2FA Boss incorrecte',
        message: `Tentative de récupération échouée depuis ${ip}.`,
        ip,
        country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
        device: formatDeviceLabel(req),
      });
      await sleepMs(1200);
      res.status(401).json({ error: 'Réponse secrète incorrecte.' });
      return;
    }
    unblockBossEverywhere({ ip, rawIdentifier: emailInput, dbState: db });
    await finalizeBossLoginWithDeviceCheck(req, res, 'RÉCUPÉRATION QUESTION SECRÈTE');
  });

  app.get('/api/auth/admin-recovery-info', (_req, res) => {
    const db = getDb();
    res.json({
      question: db.boss2faRecoveryQuestion || 'Quel est le nom de votre plateforme mondiale ?',
      answerConfigured: Boolean(db.boss2faRecoveryAnswerHash),
      emailMasked: maskEmailAddress(getEffectiveFounderEmail(db)),
    });
  });

  app.post('/api/auth/admin-recovery-setup', async (req, res) => {
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const rateKey = `recovery-setup:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Trop de tentatives. Patientez ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const db = getDb();
    if (db.boss2faRecoveryAnswerHash) {
      res.status(403).json({
        error: 'Une question secrète est déjà enregistrée. Modifiez-la depuis les paramètres après connexion.',
      });
      return;
    }

    const emailInput = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');
    const question = sanitizeText(req.body?.question, 180);
    const answerRaw = normalizeRecoveryAnswer(req.body?.answer);

    if (!isBossEmail(emailInput)) {
      recordAuthFailure(rateKey);
      res.status(403).json({ error: 'Accès non autorisé avec cette adresse. Utilisez une autre adresse mail.' });
      return;
    }

    const bossUser = db.users.find((u) => isBossEmail(u.email));
    if (!verifyBossCredential(password, db, bossUser)) {
      recordAuthFailure(rateKey);
      await sleepMs(800);
      res.status(401).json({ error: 'Identifiants incorrects.' });
      return;
    }

    if (!question || question.length < 5) {
      res.status(400).json({ error: 'La question secrète doit contenir au moins 5 caractères.' });
      return;
    }
    if (!answerRaw || answerRaw.length < 3) {
      res.status(400).json({ error: 'La réponse secrète doit contenir au moins 3 caractères.' });
      return;
    }

    db.boss2faRecoveryQuestion = question;
    db.boss2faRecoveryAnswerHash = hashPassword(answerRaw);
    addAdminLog(
      'Question secrète de secours Boss définie',
      'Configuration initiale depuis Accès secours',
      'Boss NAYO PRO',
      ip
    );
    saveDatabase(db);

    res.json({
      ok: true,
      question,
      answerConfigured: true,
      emailMasked: maskEmailAddress(getEffectiveFounderEmail(db)),
      message: 'Question secrète enregistrée avec succès.',
    });
  });

  app.post('/api/auth/admin-forgot-code/start', async (req, res) => {
    const geo = await resolveIpGeoLocation(req);
    const ip = geo.ip;
    const device = formatDeviceLabel(req);
    const emailInput = String(req.body?.email || '').trim().toLowerCase();
    const rateKey = `forgot-boss:${ip}`;
    const limit = isBossEmail(emailInput) ? { allowed: true, retryAfterSec: 0 } : checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({
        error: `Trop de demandes de réinitialisation. Patientez ${Math.ceil(limit.retryAfterSec / 60)} minute(s).`,
      });
      return;
    }

    const db = getDb();
    if (!isBossEmail(emailInput)) {
      recordAuthFailure(rateKey);
      emitBossRealtimeAlert({
        type: 'RECOVERY_FAILED',
        severity: 'HIGH',
        title: "Tentative « J'ai oublié mon code » avec mauvais email",
        message: `Email non autorisé : ${sanitizeText(emailInput, 80) || '(vide)'}.`,
        ip,
        country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
        device,
      });
      res.status(403).json({
        error: 'Accès non autorisé avec cette adresse. Utilisez une autre adresse mail.',
      });
      return;
    }

    const answerConfigured = Boolean(db.boss2faRecoveryAnswerHash);
    if (answerConfigured && db.boss2faRecoveryAnswerHash) {
      const answerInput = normalizeRecoveryAnswer(req.body?.answer);
      if (!answerInput || !verifyPassword(answerInput, db.boss2faRecoveryAnswerHash)) {
        emitBossRealtimeAlert({
          type: 'RECOVERY_FAILED',
          severity: 'HIGH',
          title: 'Question secrète incorrecte (code oublié Boss)',
          message: `Réponse invalide depuis ${geo.displayLabel}.`,
          ip,
          country: geo.isTest ? 'TEST' : `${geo.city}, ${geo.countryName}`,
          device,
        });
        await sleepMs(900);
        res.status(401).json({ error: 'Réponse à la question secrète incorrecte.' });
        return;
      }
    }
    unblockBossEverywhere({ ip: getClientIp(req), rawIdentifier: emailInput, dbState: db });

    const now = Date.now();
    for (const [id, item] of bossPendingForgotChallenges.entries()) {
      if (item.expiresAt <= now) bossPendingForgotChallenges.delete(id);
    }

    const bossEmail = getEffectiveFounderEmail(db);
    const code = generate6DigitOtp();
    const salt = crypto.randomBytes(16).toString('hex');
    const challengeId = crypto.randomBytes(24).toString('hex');

    const dispatch = await dispatchBoss2faCode('email', code, db, {
      purpose: 'reset',
      geo,
      device,
    });

    if (dispatch.status !== 'sent') {
      addAdminLog(
        "Demande « J'ai oublié mon code » Boss BLOQUÉE (Email non envoyé)",
        `${geo.displayLabel} · Appareil: ${device}`,
        BOSS_EMAIL,
        ip
      );
      saveDatabase();
      res.status(503).json({
        error:
          dispatch.notice ||
          'Email non configuré. Veuillez configurer la passerelle e-mail dans les paramètres.',
        emailConfigured: false,
        canConfigureKey: true,
        blocked: true,
      });
      return;
    }

    bossPendingForgotChallenges.set(challengeId, {
      challengeId,
      email: bossEmail,
      codeHash: hashOtpCode(code, salt),
      salt,
      expiresAt: now + BOSS_2FA_TTL_MS,
      attempts: 0,
      ip,
      createdAt: now,
    });

    addAdminLog(
      "Demande « J'ai oublié mon code » Boss (2FA Email)",
      `email:sent · ${geo.displayLabel}`,
      BOSS_EMAIL,
      ip
    );
    saveDatabase();
    res.json({
      ok: true,
      challengeId,
      channel: 'email' as const,
      emailMasked: maskEmailAddress(bossEmail),
      expiresInSec: Math.round(BOSS_2FA_TTL_MS / 1000),
      deliveryStatus: 'sent',
      answerConfigured,
      requesterLocation: geo,
      notice: `Code de réinitialisation envoyé par e-mail (${maskEmailAddress(bossEmail)}), valable 10 minutes.`,
    });
  });

  app.post('/api/auth/admin-forgot-code/complete', async (req, res) => {
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const rawCode = String(req.body?.code || '').replace(/\D/g, '').trim();
    const newCode = typeof req.body?.newCode === 'string' ? req.body.newCode.trim() : '';
    const newSecretAnswer = typeof req.body?.newSecretAnswer === 'string' ? req.body.newSecretAnswer.trim() : '';

    if (!challengeId || rawCode.length !== 6) {
      res.status(400).json({ error: 'Entrez le code à 6 chiffres reçu sur votre Email.' });
      return;
    }
    if (newCode.length < 4 || newCode.length > 128) {
      res.status(400).json({ error: 'Le nouveau code doit contenir au moins 4 caractères (ou 4 chiffres).' });
      return;
    }

    const challenge = bossPendingForgotChallenges.get(challengeId);
    if (!challenge) {
      res.status(401).json({ error: 'Session expirée ou invalide. Recommencez.' });
      return;
    }
    if (Date.now() > challenge.expiresAt) {
      bossPendingForgotChallenges.delete(challengeId);
      res.status(401).json({ error: 'Ce code a expiré (10 minutes). Demandez un nouveau code.' });
      return;
    }
    if (!verifyOtpCode(rawCode, challenge.salt, challenge.codeHash)) {
      challenge.attempts += 1;
      if (challenge.attempts >= BOSS_2FA_MAX_ATTEMPTS) {
        bossPendingForgotChallenges.delete(challengeId);
        res.status(403).json({ error: 'Trop de codes incorrects. Recommencez.' });
        return;
      }
      res.status(401).json({
        error: `Code 2FA incorrect (${BOSS_2FA_MAX_ATTEMPTS - challenge.attempts} essai(s) restant(s)).`,
      });
      return;
    }

    bossPendingForgotChallenges.delete(challengeId);
    const db = getDb();
    const ip = getClientIp(req);
    const hashed = hashPassword(newCode);
    db.adminCredentialHash = hashed;
    db.adminCredentialOverriddenAt = new Date().toISOString();
    const admin = ensureAdminAccount();
    admin.passwordHash = hashed;
    admin.suspended = false;
    if (/^\d{4}$/.test(newCode)) {
      db.adminPinHash = hashed;
      admin.secretCodeHash = hashed;
      admin.secretCodeEnc = encryptSecretCode(newCode);
      admin.hasSecretCode = true;
    }
    if (newSecretAnswer.length >= 2) {
      db.boss2faRecoveryAnswerHash = hashPassword(normalizeRecoveryAnswer(newSecretAnswer));
    }
    if (db.adminIpSecurity && db.adminIpSecurity[ip]) {
      delete db.adminIpSecurity[ip];
    }
    planetaryBlockedIps.delete(ip);
    clearCodeLoginFailuresForUser({ rawIdentifier: admin.phone, user: admin });
    clearCodeLoginFailuresForUser({ rawIdentifier: BOSS_EMAIL, user: admin });
    invalidateUserSessions(admin);
    addAdminLog('Code Boss réinitialisé via Email + 2FA', admin.phone, admin.name, ip);
    saveDatabase();

    await finalizeBossLoginWithDeviceCheck(req, res, 'RÉINITIALISATION CODE + 2FA EMAIL', {
      userId: admin.id,
      targetRole: 'ADMIN',
    });
  });

  app.post('/api/admin/change-password', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
      if (!isStrongAdminPassword(newPassword)) {
        res.status(400).json({
          error:
            'Le nouveau mot de passe Admin doit contenir au moins 12 caractères avec majuscules, minuscules, chiffres et caractère spécial.',
        });
        return;
      }
      if (process.env.ADMIN_PASSCODE?.trim()) {
        res.status(400).json({
          error: 'Le mot de passe ADMIN_PASSCODE est défini dans Settings → Secrets. Modifiez-le dans Secrets.',
        });
        return;
      }
      const db = getDb();
      if (!db.adminCredentialHash || !verifyPassword(currentPassword, db.adminCredentialHash)) {
        res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
        return;
      }
      const hashed = hashPassword(newPassword);
      db.adminCredentialHash = hashed;
      const admin = ensureAdminAccount();
      admin.passwordHash = hashed;
      invalidateUserSessions(admin, req.authUser?.jti);
      addAdminLog('Modification mot de passe Fondateur', admin.phone);
      saveDatabase();
      const freshToken = signSessionToken(admin.id, 'ADMIN', getUserSessionVersion(admin));
      res.json({ ok: true, token: freshToken, message: 'Mot de passe Admin modifié avec succès.' });
    } catch (err) {
      console.error('admin/change-password error:', err);
      res.status(500).json({ error: 'Erreur lors de la modification du mot de passe Admin.' });
    }
  });

  app.patch('/api/admin/credentials', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const db = getDb();
      const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
      const envPass = process.env.ADMIN_PASSCODE?.trim();
      const validCurrent = envPass
        ? timingSafeEqualSecret(currentPassword, envPass)
        : Boolean(db.adminCredentialHash && verifyPassword(currentPassword, db.adminCredentialHash));
      if (!validCurrent) {
        res.status(401).json({ error: 'Mot de passe actuel incorrect.' });
        return;
      }

      const newWhatsappRaw = sanitizeText(req.body?.newWhatsapp ?? req.body?.newPhone, 40);
      const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

      if (newWhatsappRaw) {
        if (process.env.ADMIN_PHONE?.trim()) {
          res.status(400).json({ error: 'ADMIN_PHONE est défini dans Secrets ; modifiez-le dans Secrets.' });
          return;
        }
        const normPhone = normalizeFounderPhone(newWhatsappRaw);
        if (normPhone.length < 8) {
          res.status(400).json({ error: 'Numéro WhatsApp du Fondateur invalide.' });
          return;
        }
        db.adminPhoneOverride = newWhatsappRaw;
      }

      if (newPassword) {
        if (!isStrongAdminPassword(newPassword)) {
          res.status(400).json({
            error:
              'Le nouveau mot de passe Admin doit contenir au moins 12 caractères avec majuscules, minuscules, chiffres et caractère spécial.',
          });
          return;
        }
        if (envPass) {
          res.status(400).json({ error: 'ADMIN_PASSCODE est défini dans Secrets ; modifiez-le dans Secrets.' });
          return;
        }
        db.adminCredentialHash = hashPassword(newPassword);
      }

      const admin = ensureAdminAccount();
      if (db.adminCredentialHash) admin.passwordHash = db.adminCredentialHash;
      let freshToken: string | undefined;
      if (newWhatsappRaw || newPassword) {
        invalidateUserSessions(admin, req.authUser?.jti);
        freshToken = signSessionToken(admin.id, 'ADMIN', getUserSessionVersion(admin));
      }
      addAdminLog('Mise à jour Identifiants Admin Fondateur', admin.phone);
      saveDatabase();
      res.json({
        ok: true,
        ...(freshToken ? { token: freshToken } : {}),
        adminPhone: getEffectiveFounderPhone(db),
        logs: db.adminLogs,
        message: 'Identifiants Administrateur mis à jour.',
      });
    } catch (err) {
      console.error('admin/credentials error:', err);
      res.status(500).json({ error: 'Erreur lors de la mise à jour des identifiants.' });
    }
  });
}
