import crypto from 'node:crypto';
import type { Express, Response } from 'express';
import type { CvItem, CvVisibility } from '../src/types.ts';
import {
  getDb,
  recordTraceability,
  sanitizePublicProvider,
  saveDatabase,
} from './store.ts';
import {
  type AuthenticatedRequest,
  checkPublicActionRateLimit,
  getClientIp,
  isSafeAttachmentDataUrl,
  optionalAuth,
  requireAuth,
  sanitizeText,
} from './serverContext.ts';

const VALID_VISIBILITIES: CvVisibility[] = ['PRIVE', 'ENTREPRISES_VERIFIEES', 'ADMIN_UNIQUEMENT'];
const MAX_CV_DATA_URL_BYTES = 2_600_000; // ~1.9 Mo binaire en base64

function sanitizeCvSummary(
  cv: CvItem,
  options: { isOwner: boolean; isAdmin: boolean; isVerifiedActiveCompany: boolean }
): CvItem {
  const { isOwner, isAdmin, isVerifiedActiveCompany } = options;
  const allowDirectContact = isOwner || isAdmin || (isVerifiedActiveCompany && cv.consentShare === true && cv.visibility === 'ENTREPRISES_VERIFIEES');
  return {
    id: cv.id,
    ownerUserId: isOwner || isAdmin ? cv.ownerUserId : undefined,
    nom: cv.nom,
    photoUrl: cv.photoUrl,
    metier: cv.metier,
    experience: cv.experience,
    whatsapp: allowDirectContact ? cv.whatsapp : '',
    ville: cv.ville,
    country: cv.country || 'RDC',
    skills: Array.isArray(cv.skills) ? cv.skills : [],
    description: cv.description,
    visibility: cv.visibility || 'PRIVE',
    consentShare: Boolean(cv.consentShare),
    consentAt: isOwner || isAdmin ? cv.consentAt : undefined,
    cvFileName: allowDirectContact ? cv.cvFileName : undefined,
    cvMimeType: allowDirectContact ? cv.cvMimeType : undefined,
    cvDataUrl: allowDirectContact ? cv.cvDataUrl : undefined,
    hasDirectContact: allowDirectContact,
    createdAt: cv.createdAt,
  };
}

function normalizeToken(value: string | undefined): string {
  return (value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function registerPhase4Routes(app: Express): void {
  // =========================================================================
  // 1. GESTION SÉCURISÉE DES CV (PDF / PHOTO, VISIBILITÉ, CONSENTEMENT)
  // =========================================================================
  app.post('/api/cvs', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const ip = getClientIp(req);
    const rate = checkPublicActionRateLimit(`cv_create:${req.authUser!.id}:${ip}`, 5, 60 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({
        error: 'Trop de publications de CV en peu de temps. Veuillez patienter avant de réessayer.',
      });
      return;
    }

    const db = getDb();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Compte introuvable.' });
      return;
    }

    const nom = sanitizeText(req.body?.nom, 120) || user.name;
    const metier = sanitizeText(req.body?.metier, 120);
    const experience = sanitizeText(req.body?.experience, 160) || 'Expérience non précisée';
    const whatsapp = sanitizeText(req.body?.whatsapp, 40) || user.phone;
    const ville = sanitizeText(req.body?.ville, 100) || user.commune || user.province || 'Kinshasa';
    const country = sanitizeText(req.body?.country, 80) || 'RDC';
    const description = sanitizeText(req.body?.description, 600) || undefined;
    const skillsInput = Array.isArray(req.body?.skills)
      ? req.body.skills.map((s: unknown) => sanitizeText(s, 40)).filter(Boolean).slice(0, 12)
      : sanitizeText(req.body?.skills, 280)
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 12);

    const visibilityRaw = sanitizeText(req.body?.visibility, 40).toUpperCase() as CvVisibility;
    const visibility: CvVisibility = VALID_VISIBILITIES.includes(visibilityRaw) ? visibilityRaw : 'PRIVE';
    const consentShare = req.body?.consentShare === true;

    if (visibility === 'ENTREPRISES_VERIFIEES' && !consentShare) {
      res.status(400).json({
        error: 'Votre consentement explicite est obligatoire pour rendre votre CV accessible aux entreprises vérifiées.',
      });
      return;
    }

    if (!nom || !metier || !whatsapp) {
      res.status(400).json({ error: 'Veuillez renseigner votre nom, métier et numéro WhatsApp.' });
      return;
    }

    const rawPhoto = req.body?.photoUrl;
    const photoUrl = rawPhoto ? isSafeAttachmentDataUrl(rawPhoto) : undefined;
    if (rawPhoto && !photoUrl) {
      res.status(400).json({ error: 'Photo de profil invalide (PNG, JPEG ou WebP requis).' });
      return;
    }

    const rawCvDataUrl = req.body?.cvDataUrl;
    let cvDataUrl: string | undefined;
    let cvMimeType: string | undefined;
    if (rawCvDataUrl) {
      if (typeof rawCvDataUrl === 'string' && rawCvDataUrl.length > MAX_CV_DATA_URL_BYTES) {
        res.status(413).json({ error: 'Le fichier CV est trop volumineux (max ~1,9 Mo).' });
        return;
      }
      cvDataUrl = isSafeAttachmentDataUrl(rawCvDataUrl);
      if (!cvDataUrl) {
        res.status(400).json({
          error: 'Format de CV invalide. Formats acceptés : PDF, PNG, JPEG ou WebP uniquement.',
        });
        return;
      }
      const mimeMatch = /^data:([^;,]+);/i.exec(cvDataUrl);
      cvMimeType = mimeMatch ? mimeMatch[1].toLowerCase() : undefined;
    }

    const cvFileName = sanitizeText(req.body?.cvFileName, 140) || undefined;
    const nowIso = new Date().toISOString();

    const newCv: CvItem = {
      id: `cv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      ownerUserId: user.id,
      nom,
      photoUrl,
      metier,
      experience,
      whatsapp,
      ville,
      country,
      skills: skillsInput,
      description,
      visibility,
      consentShare,
      consentAt: consentShare ? nowIso : undefined,
      cvFileName,
      cvMimeType,
      cvDataUrl,
      hasDirectContact: true,
      createdAt: nowIso,
    };

    if (!Array.isArray(db.candidateCvs)) {
      db.candidateCvs = [];
    }
    db.candidateCvs.unshift(newCv);
    if (!saveDatabase()) {
      db.candidateCvs = db.candidateCvs.filter((c) => c.id !== newCv.id);
      res.status(503).json({
        error: 'Enregistrement temporairement indisponible. Votre CV n’a pas été sauvegardé, veuillez réessayer.',
      });
      return;
    }

    recordTraceability({
      category: 'CV',
      actorUserId: user.id,
      actorName: nom,
      actorMatricule: user.matricule,
      summary: `CV créé (${metier}) — visibilité: ${visibility}, consentement: ${consentShare ? 'oui' : 'non'}.`,
    });

    res.status(201).json({
      cv: sanitizeCvSummary(newCv, { isOwner: true, isAdmin: user.role === 'ADMIN', isVerifiedActiveCompany: false }),
      message:
        visibility === 'ENTREPRISES_VERIFIEES'
          ? 'CV enregistré et partagé uniquement avec les entreprises vérifiées (selon votre consentement).'
          : 'CV enregistré en mode privé. Aucune coordonnée n’est exposée publiquement.',
    });
  });

  app.get('/api/cvs/my', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const list = (db.candidateCvs || [])
      .filter((c) => c.ownerUserId === req.authUser!.id)
      .map((c) => sanitizeCvSummary(c, { isOwner: true, isAdmin: req.authUser!.role === 'ADMIN', isVerifiedActiveCompany: false }));
    res.json({ cvs: list });
  });

  // Annuaire CV classé par métier : strictement zéro CV privé et zéro coordonnée non autorisée
  app.get('/api/cvs/directory', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const metierFilter = normalizeToken(typeof req.query.metier === 'string' ? req.query.metier : '');
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const isAdmin = user?.role === 'ADMIN';
    const company = user?.role === 'ENTREPRISE' && user.providerId
      ? db.providers.find((p) => p.id === user.providerId)
      : undefined;
    const isVerifiedActiveCompany = Boolean(
      company && company.subscriptionStatus === 'ACTIF' && company.verified === true
    );

    const visibleCvs = (db.candidateCvs || [])
      .filter((c) => {
        if (isAdmin) return true;
        if (user && c.ownerUserId === user.id) return true;
        // Les CV PRIVE ou ADMIN_UNIQUEMENT ne sont JAMAIS exposés
        return c.visibility === 'ENTREPRISES_VERIFIEES' && c.consentShare === true;
      })
      .filter((c) => {
        if (!metierFilter) return true;
        return normalizeToken(c.metier).includes(metierFilter);
      })
      .map((c) =>
        sanitizeCvSummary(c, {
          isOwner: Boolean(user && c.ownerUserId === user.id),
          isAdmin: Boolean(isAdmin),
          isVerifiedActiveCompany,
        })
      );

    const byMetier: Record<string, CvItem[]> = {};
    for (const cv of visibleCvs) {
      const key = cv.metier || 'Autre';
      if (!byMetier[key]) byMetier[key] = [];
      byMetier[key].push(cv);
    }

    res.json({
      total: visibleCvs.length,
      cvs: visibleCvs,
      byMetier,
    });
  });

  // =========================================================================
  // 2. SIGNALEMENT DE FAUSSES OFFRES D'EMPLOI
  // =========================================================================
  app.post('/api/jobs/:id/report', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const job = db.jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Offre introuvable.' });
      return;
    }

    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }

    if (user.role === 'ENTREPRISE' && user.providerId && user.providerId === job.companyId) {
      res.status(400).json({ error: 'Vous ne pouvez pas signaler votre propre offre.' });
      return;
    }

    const reason = sanitizeText(req.body?.reason, 300);
    if (reason.length < 5) {
      res.status(400).json({ error: 'Veuillez décrire brièvement le motif du signalement (min 5 caractères).' });
      return;
    }

    if (!Array.isArray(db.jobReports)) {
      db.jobReports = [];
    }
    const duplicate = db.jobReports.some((r) => r.jobId === job.id && r.reporterUserId === user.id);
    if (duplicate) {
      res.status(409).json({ error: 'Vous avez déjà signalé cette offre.' });
      return;
    }

    const nowIso = new Date().toISOString();
    const reportEntry = {
      id: `jrep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      jobId: job.id,
      jobTitle: job.title,
      companyId: job.companyId,
      reporterUserId: user.id,
      reason,
      createdAt: nowIso,
    };

    const prevStatus = job.status;
    const prevCount = job.reportCount || 0;
    db.jobReports.unshift(reportEntry);
    const distinctReports = db.jobReports.filter((r) => r.jobId === job.id).length;
    job.reportCount = distinctReports;

    let autoPaused = false;
    if (distinctReports >= 3 && job.status === 'VALIDÉE') {
      job.status = 'EN ATTENTE';
      autoPaused = true;
    }

    const adminReport = {
      id: `rep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      targetType: 'provider' as const,
      targetId: job.id,
      providerId: job.companyId,
      providerName: `Offre emploi: ${job.title} (${job.companyName})`,
      reason: `[FAUSSE OFFRE] ${reason}`,
      reporterName: user.name,
      reporterUserId: user.id,
      severity: 'urgent' as const,
      status: 'Ouvert' as const,
      createdAt: nowIso,
    };
    db.reports.unshift(adminReport);

    if (!saveDatabase()) {
      db.jobReports = db.jobReports.filter((r) => r.id !== reportEntry.id);
      db.reports = db.reports.filter((r) => r.id !== adminReport.id);
      job.status = prevStatus;
      job.reportCount = prevCount;
      res.status(503).json({ error: 'Enregistrement indisponible. Signalement non enregistré.' });
      return;
    }

    res.status(201).json({
      ok: true,
      reportCount: distinctReports,
      autoPaused,
      message: autoPaused
        ? 'Merci. Cette offre a reçu plusieurs signalements et a été mise en pause pour vérification Admin.'
        : 'Signalement transmis à l’équipe Admin NAYOpro pour vérification.',
    });
  });

  // =========================================================================
  // 3. ENTREPRISES INSCRITES & VÉRIFIÉES + RECOMMANDATIONS BIDIRECTIONNELLES
  // =========================================================================
  app.get('/api/jobs/verified-companies', (_req, res: Response) => {
    const db = getDb();
    const companies = (db.providers || [])
      .filter((p) => (p.accountCategory === 'ENTREPRISE' || p.accountType === 'ENTREPRISE') && p.subscriptionStatus === 'ACTIF' && p.verified === true)
      .map((p) => sanitizePublicProvider(p));
    res.json({ total: companies.length, companies });
  });

  app.get('/api/jobs/recommendations', optionalAuth, (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const metierQuery = normalizeToken(typeof req.query.metier === 'string' ? req.query.metier : '');
    const cityQuery = normalizeToken(typeof req.query.city === 'string' ? req.query.city : '');
    const user = req.authUser ? db.users.find((u) => u.id === req.authUser!.id) : undefined;
    const isAdmin = user?.role === 'ADMIN';
    const company = user?.role === 'ENTREPRISE' && user.providerId
      ? db.providers.find((p) => p.id === user.providerId)
      : undefined;
    const isVerifiedActiveCompany = Boolean(
      company && company.subscriptionStatus === 'ACTIF' && company.verified === true
    );

    const verifiedCompanies = (db.providers || []).filter(
      (p) => (p.accountCategory === 'ENTREPRISE' || p.accountType === 'ENTREPRISE') && p.subscriptionStatus === 'ACTIF' && p.verified === true
    );
    const verifiedIds = new Set(verifiedCompanies.map((c) => c.id));

    const recommendedCompanies = verifiedCompanies
      .filter((c) => {
        if (!metierQuery && !cityQuery) return true;
        const hay = normalizeToken(`${c.name} ${c.profession || ''} ${c.departmentId || ''} ${c.commune || ''} ${c.province || ''}`);
        const okMetier = !metierQuery || hay.includes(metierQuery);
        const okCity = !cityQuery || hay.includes(cityQuery);
        return okMetier && okCity;
      })
      .slice(0, 10)
      .map((c) => sanitizePublicProvider(c));

    const recommendedJobs = (db.jobs || [])
      .filter((j) => j.status === 'VALIDÉE' && (verifiedIds.has(j.companyId) || !db.providers.some((p) => p.id === j.companyId)))
      .filter((j) => {
        if (!metierQuery && !cityQuery) return true;
        const hay = normalizeToken(`${j.title} ${j.domain} ${j.skills.join(' ')} ${j.commune} ${j.province || ''} ${j.country || ''}`);
        const okMetier = !metierQuery || hay.includes(metierQuery);
        const okCity = !cityQuery || hay.includes(cityQuery);
        return okMetier && okCity;
      })
      .slice(0, 10);

    // Recommandations de candidats uniquement pour entreprises vérifiées actives ou Admin (résumé anonymisé sans coordonnées sans consentement)
    const recommendedCandidates =
      isAdmin || isVerifiedActiveCompany
        ? (db.candidateCvs || [])
            .filter((c) => c.visibility === 'ENTREPRISES_VERIFIEES' && c.consentShare === true)
            .filter((c) => {
              if (!metierQuery && !cityQuery) return true;
              const hay = normalizeToken(`${c.metier} ${(c.skills || []).join(' ')} ${c.ville} ${c.country || ''}`);
              const okMetier = !metierQuery || hay.includes(metierQuery);
              const okCity = !cityQuery || hay.includes(cityQuery);
              return okMetier && okCity;
            })
            .slice(0, 10)
            .map((c) => sanitizeCvSummary(c, { isOwner: false, isAdmin: Boolean(isAdmin), isVerifiedActiveCompany }))
        : [];

    res.json({
      recommendedCompanies,
      recommendedJobs,
      recommendedCandidates,
    });
  });
}
